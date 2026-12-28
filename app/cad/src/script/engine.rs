//! QuickJS and the TypeScript compiler behind it.

use super::{Call, Entry, Event, Happened, Motion, Ran, Shown, change};
use crate::model::{Document, Feature};
use crate::value::eval;
use oxc::allocator::Allocator;
use oxc::codegen::{Codegen, CodegenOptions};
use oxc::parser::Parser;
use oxc::semantic::SemanticBuilder;
use oxc::span::SourceType;
use oxc::transformer::{TransformOptions, Transformer};
use oxc_sourcemap::SourceMap;
use rquickjs::loader::{Loader, Resolver};
use rquickjs::{CatchResultExt, CaughtError, Context, Ctx, Exception, Function, Module, Object, Runtime, Value};
use std::cell::RefCell;
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::{Duration, Instant};

const PRELUDE: &str = include_str!("tierra.js");
const MEMORY: usize = 64 << 20;
const TIME: Duration = Duration::from_secs(10);
/// Each change builds geometry outside the script's time, so their number is limited too.
const CHANGES: usize = 500;

/// Where each line of the compiled scripts came from.
type Maps = Rc<RefCell<HashMap<String, SourceMap<'static>>>>;

fn compile(path: &str, source: &str) -> Result<(String, SourceMap<'static>), String> {
    let allocator = Allocator::default();
    let parsed = Parser::new(&allocator, source, SourceType::ts()).parse();
    let at = |offset: usize| source[..offset.min(source.len())].matches('\n').count() + 1;
    if let Some(error) = parsed.diagnostics.iter().next() {
        let line = error.labels.first().map_or(1, |l| at(l.offset() as usize));
        return Err(format!("{path}:{line}: {}", error.message));
    }
    let mut program = parsed.program;
    let scoping = SemanticBuilder::new().build(&program).semantic.into_scoping();
    let options = TransformOptions::default();
    let done = Transformer::new(&allocator, Path::new(path), &options).build_with_scoping(scoping, &mut program);
    if let Some(error) = done.diagnostics.iter().next() {
        return Err(format!("{path}: {}", error.message));
    }
    let options = CodegenOptions { source_map_path: Some(PathBuf::from(path)), ..Default::default() };
    let out = Codegen::new().with_options(options).build(&program);
    Ok((out.code, out.map.ok_or("no source map")?.into_owned()))
}

/// `tierra`, and files beside each other. Nothing outside the scripts folder.
struct Files {
    dir: PathBuf,
    maps: Maps,
}

impl Resolver for Files {
    fn resolve<'js>(
        &mut self,
        _: &Ctx<'js>,
        base: &str,
        name: &str,
        _: Option<rquickjs::loader::ImportAttributes<'js>>,
    ) -> rquickjs::Result<String> {
        if name == "tierra" {
            return Ok(name.into());
        }
        let wrong = || rquickjs::Error::new_resolving(base, name);
        if !name.starts_with("./") && !name.starts_with("../") {
            return Err(wrong());
        }
        let mut parts: Vec<&str> = base.split('/').collect();
        parts.pop();
        for piece in name.split('/') {
            match piece {
                "." | "" => {}
                ".." => drop(parts.pop().ok_or_else(wrong)?),
                piece => parts.push(piece),
            }
        }
        let mut path = parts.join("/");
        if !path.ends_with(".ts") {
            path.push_str(".ts");
        }
        Ok(path)
    }
}

impl Loader for Files {
    fn load<'js>(
        &mut self,
        ctx: &Ctx<'js>,
        name: &str,
        _: Option<rquickjs::loader::ImportAttributes<'js>>,
    ) -> rquickjs::Result<Module<'js>> {
        if name == "tierra" {
            return Module::declare(ctx.clone(), name, PRELUDE);
        }
        let code = read(&self.dir, name).and_then(|source| compile(name, &source));
        let (code, map) = code.map_err(|why| Exception::throw_message(ctx, &why))?;
        self.maps.borrow_mut().insert(name.into(), map);
        Module::declare(ctx.clone(), name, code)
    }
}

fn read(dir: &Path, name: &str) -> Result<String, String> {
    let path = dir.join(name);
    let inside = path.canonicalize().ok().zip(dir.canonicalize().ok()).is_some_and(|(p, d)| p.starts_with(d));
    if !inside {
        return Err(format!("there is no script “{name}”"));
    }
    let size = fs::metadata(&path).map_err(|e| e.to_string())?.len();
    if size > 1 << 20 {
        return Err(format!("{name} is too large"));
    }
    fs::read_to_string(path).map_err(|e| format!("{name} could not be read: {e}"))
}

/// The message, and the line of the TypeScript file where it happened.
fn explain(error: CaughtError, maps: &Maps) -> String {
    let (message, stack) = match &error {
        CaughtError::Exception(e) => (e.message().unwrap_or_default(), e.stack().unwrap_or_default()),
        CaughtError::Value(v) => {
            (v.as_string().and_then(|s| s.to_string().ok()).unwrap_or("something was thrown".into()), String::new())
        }
        CaughtError::Error(e) => (e.to_string(), String::new()),
    };
    let message = if message == "interrupted" { "the script took too long".into() } else { message };
    let maps = maps.borrow();
    // Frames look like "at run (my-tools.ts:4:12)". The first one in a script is the closest.
    let place = stack.lines().find_map(|frame| {
        let inner = frame.trim().trim_end_matches(')');
        let inner = inner.rsplit_once('(').map_or(inner.trim_start_matches("at "), |x| x.1);
        let mut pieces = inner.rsplitn(3, ':');
        let column: u32 = pieces.next()?.parse().ok()?;
        let line: u32 = pieces.next()?.parse().ok()?;
        let file = pieces.next()?;
        let map = maps.get(file)?;
        let table = map.generate_lookup_table();
        let token = map.lookup_token(&table, line.checked_sub(1)?, column.saturating_sub(1))?;
        Some(format!("{file}:{}", token.get_src_line() + 1))
    });
    match place {
        Some(place) => format!("{place}: {message}"),
        None => message,
    }
}

struct Session {
    document: Document,
    changes: usize,
    messages: Vec<String>,
    /// What the script read last, until it changes something.
    state: Option<String>,
}

type Shared = Rc<RefCell<Session>>;

/// What the script reads: the recipe, with the size of each part.
fn state(document: &Document) -> String {
    let parts: Vec<_> = document
        .parts
        .iter()
        .map(|p| {
            let built = p.build(&document.variables);
            let solid = built.solid();
            let at = p.place(&document.variables).unwrap_or_default();
            let volume = solid.and_then(|s| s.volume().ok()).unwrap_or(0.0);
            let b = solid.and_then(|s| s.bounds().ok()).unwrap_or([0.0; 6]);
            serde_json::json!({ "id": p.id, "name": p.name, "material": p.material, "color": p.color,
                "size": [b[3] - b[0], b[4] - b[1], b[5] - b[2]], "volume": volume,
                "at": at,
                "copies": document.copies.iter().filter(|c| c.of == p.id).map(|c| serde_json::json!({ "id": c.id,
                    "at": c.at.each_ref().map(|t| eval(t, &document.variables).unwrap_or(0.0)) })).collect::<Vec<_>>(),
                "box": [[b[0] + at[0], b[1] + at[1], b[2] + at[2]], [b[3] + at[0], b[4] + at[1], b[5] + at[2]]] })
        })
        .collect();
    serde_json::json!({ "parts": parts }).to_string()
}

fn host<'js>(ctx: &Ctx<'js>, session: &Shared) -> rquickjs::Result<Object<'js>> {
    let host = Object::new(ctx.clone())?;
    let s = session.clone();
    host.set(
        "state",
        Function::new(ctx.clone(), move || {
            let mut s = s.borrow_mut();
            let now = s.state.take().unwrap_or_else(|| state(&s.document));
            s.state = Some(now.clone());
            now
        })?,
    )?;
    let s = session.clone();
    host.set(
        "change",
        Function::new(ctx.clone(), move |ctx: Ctx<'js>, command: String| -> rquickjs::Result<()> {
            let mut s = s.borrow_mut();
            s.changes += 1;
            if s.changes > CHANGES {
                return Err(Exception::throw_message(&ctx, "a script can make 500 changes at most"));
            }
            s.state = None;
            change(&mut s.document, &command).map_err(|why| Exception::throw_message(&ctx, &why))
        })?,
    )?;
    let s = session.clone();
    host.set(
        "value",
        Function::new(ctx.clone(), move |ctx: Ctx<'js>, formula: String| -> rquickjs::Result<f64> {
            eval(&formula, &s.borrow().document.variables).map_err(|why| Exception::throw_message(&ctx, &why))
        })?,
    )?;
    let s = session.clone();
    host.set(
        "message",
        Function::new(ctx.clone(), move |message: String| {
            let mut s = s.borrow_mut();
            if s.messages.len() < 20 {
                s.messages.push(message.chars().take(200).collect());
            }
        })?,
    )?;
    Ok(host)
}

/// Loads a file in a fresh engine, and calls `name` of the prelude with its default export.
fn call<R>(
    dir: &Path,
    file: &str,
    session: &Shared,
    with: impl for<'js> FnOnce(&Ctx<'js>, Function<'js>, Value<'js>) -> rquickjs::Result<R>,
    name: &str,
) -> Result<R, String> {
    let fail = |e: rquickjs::Error| format!("the script engine failed: {e}");
    let runtime = Runtime::new().map_err(fail)?;
    runtime.set_memory_limit(MEMORY);
    runtime.set_max_stack_size(512 << 10);
    let end = Instant::now() + TIME;
    runtime.set_interrupt_handler(Some(Box::new(move || Instant::now() > end)));
    let maps: Maps = Default::default();
    runtime.set_loader(Files { dir: dir.into(), maps: maps.clone() }, Files { dir: dir.into(), maps: maps.clone() });
    let context = Context::full(&runtime).map_err(fail)?;
    context.with(|ctx| {
        let done = (|| {
            ctx.globals().set("__host", host(&ctx, session)?)?;
            // The same input always gives the same result.
            ctx.eval::<(), _>(
                "delete globalThis.Date; delete globalThis.performance; { let n = 1; Math.random = () => (n = (n * 48271) % 2147483647) / 2147483647; }",
            )?;
            let tierra: Object = Module::import(&ctx, "tierra")?.finish()?;
            let script: Object = Module::import(&ctx, format!("./{file}"))?.finish()?;
            with(&ctx, tierra.get(name)?, script.get("default")?)
        })();
        done.catch(&ctx).map_err(|e| explain(e, &maps))
    })
}

fn session(document: &Document) -> Shared {
    Rc::new(RefCell::new(Session { document: document.clone(), changes: 0, messages: Vec::new(), state: None }))
}

pub fn list(dir: &Path, file: &str, document: &Document, part: Option<&str>) -> Result<Option<Entry>, String> {
    let json =
        call(dir, file, &session(document), |_, list, entry| list.call::<_, String>((entry, part.unwrap_or(""))), "__list")?;
    serde_json::from_str(&json).map_err(|e| format!("{file}: the menu is not valid: {e}"))
}

pub fn run(dir: &Path, file: &str, document: &Document, c: &Call) -> Result<Ran, String> {
    let session = session(document);
    let values = serde_json::to_string(&c.values).map_err(|e| e.to_string())?;
    let part = c.part.clone().unwrap_or_default();
    let name = call(dir, file, &session, |_, run, entry| run.call::<_, String>((entry, c.path.clone(), values, part)), "__run")?;
    let session = session.borrow();
    Ok(Ran { document: session.document.clone(), name, messages: session.messages.clone() })
}

pub fn show(
    dir: &Path,
    file: &str,
    document: &Document,
    tab: &str,
    part: Option<&str>,
    state: Option<&serde_json::Value>,
) -> Result<Option<Shown>, String> {
    let state = state.map(ToString::to_string).unwrap_or_default();
    let (tab, part) = (tab.to_string(), part.unwrap_or_default().to_string());
    let json = call(dir, file, &session(document), |_, show, entry| show.call::<_, String>((entry, tab, part, state)), "__show")?;
    serde_json::from_str(&json).map_err(|e| format!("{file}: the view is not valid: {e}"))
}

pub fn event(dir: &Path, file: &str, document: &Document, e: &Event) -> Result<Happened, String> {
    #[derive(serde::Deserialize)]
    struct Out {
        name: String,
        state: serde_json::Value,
    }
    let session = session(document);
    let values = serde_json::to_string(&e.values).map_err(|e| e.to_string())?;
    let state = if e.state.is_null() { String::new() } else { e.state.to_string() };
    let (path, value, part) = (e.path.clone(), e.value.clone(), e.part.clone().unwrap_or_default());
    let json =
        call(dir, file, &session, |_, run, entry| run.call::<_, String>((entry, part, state, path, value, values)), "__event")?;
    let out: Out = serde_json::from_str(&json).map_err(|x| format!("{file}: {x}"))?;
    let session = session.borrow();
    let ran = Ran { document: session.document.clone(), name: out.name, messages: session.messages.clone() };
    Ok(Happened { ran, state: out.state })
}

pub fn feature(
    dir: &Path,
    file: &str,
    document: &Document,
    values: &BTreeMap<String, String>,
) -> Result<(String, Vec<Feature>), String> {
    #[derive(serde::Deserialize)]
    struct Out {
        name: String,
        made: Vec<Feature>,
    }
    let values = serde_json::to_string(values).map_err(|e| e.to_string())?;
    let json = call(dir, file, &session(document), |_, build, entry| build.call::<_, String>((entry, values)), "__build")?;
    let out: Out = serde_json::from_str(&json).map_err(|e| format!("{file}: what it made is not valid: {e}"))?;
    Ok((out.name, out.made))
}

pub fn motion(dir: &Path, file: &str, document: &Document) -> Result<Motion, String> {
    let json = call(dir, file, &session(document), |_, frames, entry| frames.call::<_, String>((entry,)), "__motion")?;
    serde_json::from_str(&json).map_err(|e| format!("{file}: the movement is not valid: {e}"))
}
