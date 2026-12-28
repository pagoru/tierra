//! Rollback and forward. Design and Assembly each step through their own changes, and leave the other's alone.
//! Everything is read from the commits: rolling adds one, and never takes one away.

use crate::model::{Copied, Document, Part};
use crate::repo::{Commit, Repo};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// In the message of a change: where it belongs.
const AREA: &str = "Tierra-Area: ";
/// In the message of a roll: where, and how many steps. Less than 0 is back.
const ROLL: &str = "Tierra-Roll: ";
/// In the message of an undo in Tierra 0.1: the version that it went back to.
const RESTORES: &str = "Tierra-Restores: ";
/// How many steps without an effect the buttons pass over.
const PASSED: usize = 200;

/// Of a commit that only changes scripts. It is no step of the design or the assembly.
const SCRIPTS: &str = "scripts";

/// The commit message of a change to the scripts.
pub fn sign_scripts(message: &str) -> String {
    format!("{message}\n\n{AREA}{SCRIPTS}")
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Area {
    /// The parts, their features and the variables.
    Design,
    /// Where the parts stand.
    Assembly,
}

impl Area {
    fn word(self) -> &'static str {
        match self {
            Self::Design => "design",
            Self::Assembly => "assembly",
        }
    }

    fn parse(word: &str) -> Option<Self> {
        [Self::Design, Self::Assembly].into_iter().find(|a| a.word() == word)
    }

    /// The commit message of a change.
    pub fn sign(self, message: &str) -> String {
        format!("{message}\n\n{AREA}{}", self.word())
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Step {
    pub hash: String,
    pub message: String,
    pub when: i64,
}

/// The history of one area, as the window shows it.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Steps {
    /// Oldest first, with the ones that were rolled back at the end.
    pub list: Vec<Step>,
    /// How many of them are in the open version.
    pub done: usize,
    /// Where the two buttons go. None: there is nothing to roll.
    pub back: Option<usize>,
    pub forward: Option<usize>,
}

/// Places in the chain.
#[derive(Clone, Default)]
struct Stack {
    done: Vec<usize>,
    /// The next one to go forward to is last.
    undone: Vec<usize>,
}

impl Stack {
    fn list(&self) -> Vec<usize> {
        self.done.iter().chain(self.undone.iter().rev()).copied().collect()
    }
}

pub struct Trail<'a> {
    repo: &'a Repo,
    chain: Vec<Commit>,
    design: Stack,
    assembly: Stack,
}

fn title(c: &Commit) -> &str {
    c.message.lines().next().unwrap_or_default()
}

fn note<'c>(c: &'c Commit, key: &str) -> Option<&'c str> {
    c.message.lines().rev().find_map(|l| l.strip_prefix(key)).map(str::trim)
}

fn roll(c: &Commit) -> Option<(Area, i64)> {
    let (area, steps) = note(c, ROLL)?.split_once(' ')?;
    Some((Area::parse(area)?, steps.parse().ok()?))
}

fn area(c: &Commit) -> Area {
    // Tierra 0.1 did not write the area. Only a move belonged to the assembly.
    let old = if title(c).starts_with("Move ") { Area::Assembly } else { Area::Design };
    note(c, AREA).and_then(Area::parse).unwrap_or(old)
}

fn place<'d>(document: &'d Document, part: &Part) -> Option<&'d [String; 3]> {
    document.parts.iter().find(|p| p.id == part.id).map(|p| &p.at)
}

/// Takes over the copies that one move added, moved or deleted.
fn move_copies(document: &mut Document, from: &Document, to: &Document) {
    let find = |d: &Document, id: &str| d.copies.iter().find(|c| c.id == id).cloned();
    let changed: Vec<&Copied> = from.copies.iter().chain(&to.copies).filter(|c| find(from, &c.id) != find(to, &c.id)).collect();
    for c in changed {
        let new = find(to, &c.id).filter(|new| document.parts.iter().any(|p| p.id == new.of));
        match (document.copies.iter().position(|old| old.id == c.id), new) {
            (Some(i), Some(new)) => document.copies[i] = new,
            (Some(i), None) => drop(document.copies.remove(i)),
            (None, Some(new)) => document.copies.push(new),
            (None, None) => {}
        }
    }
}

impl<'a> Trail<'a> {
    pub fn read(repo: &'a Repo) -> Result<Self, String> {
        let chain = repo.chain()?;
        let restored: Vec<Option<usize>> = chain
            .iter()
            .map(|c| note(c, RESTORES).and_then(|full| chain.iter().position(|c| full.starts_with(&c.hash))))
            .collect();
        let mut then: HashMap<usize, (Stack, Stack)> = HashMap::new();
        let (mut design, mut assembly) = (Stack::default(), Stack::default());
        for (i, c) in chain.iter().enumerate() {
            let pick = |a, design, assembly| if a == Area::Design { design } else { assembly };
            if let Some(old) = restored[i].and_then(|target| then.get(&target)) {
                (design, assembly) = old.clone();
                design.undone.clear();
                assembly.undone.clear();
            } else if let Some((a, steps)) = roll(c) {
                let stack = pick(a, &mut design, &mut assembly);
                for _ in 0..steps.unsigned_abs().min(chain.len() as u64) {
                    let (from, to) =
                        if steps < 0 { (&mut stack.done, &mut stack.undone) } else { (&mut stack.undone, &mut stack.done) };
                    to.extend(from.pop());
                }
            } else if i > 0 && note(c, AREA) != Some(SCRIPTS) {
                let stack = pick(area(c), &mut design, &mut assembly);
                stack.done.push(i);
                stack.undone.clear();
            }
            if restored.contains(&Some(i)) {
                then.insert(i, (design.clone(), assembly.clone()));
            }
        }
        Ok(Self { repo, chain, design, assembly })
    }

    fn stack(&self, area: Area) -> &Stack {
        if area == Area::Design { &self.design } else { &self.assembly }
    }

    fn document(&self, at: usize) -> Result<Document, String> {
        self.repo.documents(&[&self.chain[at].hash])?.pop().ok_or("an older version is empty".into())
    }

    pub fn steps(&self, area: Area, now: &Document) -> Steps {
        let stack = self.stack(area);
        let step = |i: usize| {
            let c = &self.chain[i];
            Step { hash: c.hash.clone(), message: title(c).into(), when: c.when }
        };
        // A version that cannot be read can still be looked at, but not rolled.
        let next = |back| self.next(area, now, back).ok().flatten();
        Steps {
            list: stack.list().into_iter().map(step).collect(),
            done: stack.done.len(),
            back: next(true),
            forward: next(false),
        }
    }

    /// The nearest step that changes something: a move of a part that is gone does not.
    fn next(&self, area: Area, now: &Document, back: bool) -> Result<Option<usize>, String> {
        let stack = self.stack(area);
        let (done, all) = (stack.done.len(), stack.list().len());
        let left = if back { done } else { all - done };
        let target = |n: usize| if back { done - n } else { done + n };
        if left == 0 || area == Area::Design {
            return Ok((left > 0).then(|| target(1)));
        }
        for most in [1, left.min(PASSED)] {
            let mut n = 0;
            let mut found = None;
            self.walk(now, target(most), |document| {
                n += 1;
                if found.is_none() && document != now {
                    found = Some(target(n));
                }
            })?;
            if found.is_some() {
                return Ok(found);
            }
        }
        Ok(None)
    }

    /// Takes the assembly to step `to`, one move after another.
    fn walk(&self, now: &Document, to: usize, mut each: impl FnMut(&Document)) -> Result<Document, String> {
        let (list, done) = (self.assembly.list(), self.assembly.done.len());
        let back = to < done;
        let path: Vec<usize> = if back { list[to..done].iter().rev().copied().collect() } else { list[done..to].to_vec() };
        let hashes: Vec<&str> = path.iter().flat_map(|i| [i - 1, *i]).map(|i| self.chain[i].hash.as_str()).collect();
        let mut document = now.clone();
        for pair in self.repo.documents(&hashes)?.as_chunks::<2>().0 {
            let (from, to) = if back { (&pair[1], &pair[0]) } else { (&pair[0], &pair[1]) };
            for part in &mut document.parts {
                if let (Some(old), Some(new)) = (place(from, part), place(to, part))
                    && old != new
                {
                    part.at = new.clone();
                }
            }
            move_copies(&mut document, from, to);
            each(&document);
        }
        Ok(document)
    }

    /// The document with `area` at step `to` of its list, and the message for the commit.
    pub fn roll(&self, area: Area, now: &Document, to: usize) -> Result<(Document, String), String> {
        let (list, done) = (self.stack(area).list(), self.stack(area).done.len());
        if to > list.len() || to == done {
            return Err("there is nothing to roll".into());
        }
        let document = match area {
            Area::Assembly => self.walk(now, to, |_| {})?,
            Area::Design => {
                let mut old = self.document(if to == 0 { 0 } else { list[to - 1] })?;
                // A part that comes back stands where the assembly last had it.
                let placed = self.document(self.assembly.done.last().copied().unwrap_or(0))?;
                for part in &mut old.parts {
                    if let Some(at) = place(now, part).or(place(&placed, part)) {
                        part.at = at.clone();
                    }
                }
                // Copies belong to the assembly: as they are now, or as they were for a part that comes back.
                let had = |id: &str| now.parts.iter().any(|p| p.id == id);
                let back = placed.copies.iter().filter(|c| !had(&c.of));
                old.copies = now.copies.iter().chain(back).filter(|c| old.parts.iter().any(|p| p.id == c.of)).cloned().collect();
                old
            }
        };
        let steps = to as i64 - done as i64;
        let word = if steps < 0 { "Roll back" } else { "Go forward" };
        let what = match steps {
            -1 => format!("{word}: {}", title(&self.chain[list[to]])),
            1 => format!("{word}: {}", title(&self.chain[list[to - 1]])),
            _ => format!("{word} {} {} changes", steps.abs(), area.word()),
        };
        Ok((document, format!("{what}\n\n{ROLL}{} {steps}", area.word())))
    }
}
