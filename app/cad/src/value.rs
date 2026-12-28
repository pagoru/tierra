//! Typed values: a number or a formula such as `rod + 0.2`, kept exactly as typed.

use std::collections::BTreeMap;

pub type Variables = BTreeMap<String, String>;

struct Reader<'a> {
    rest: &'a str,
    variables: &'a Variables,
    open: Vec<String>,
}

/// The value in mm. A formula can use variables, which can use each other.
pub fn eval(text: &str, variables: &Variables) -> Result<f64, String> {
    eval_in(text, variables, Vec::new())
}

fn eval_in(text: &str, variables: &Variables, open: Vec<String>) -> Result<f64, String> {
    let mut r = Reader { rest: text, variables, open };
    let value = r.sum(0)?;
    r.skip();
    if !r.rest.is_empty() {
        return Err(format!("“{text}” is not a number or a formula"));
    }
    if value.is_finite() { Ok(value) } else { Err(format!("“{text}” has no finite result")) }
}

pub fn is_name(name: &str) -> bool {
    name.starts_with(|c: char| c.is_alphabetic() || c == '_') && name.chars().all(|c| c.is_alphanumeric() || c == '_')
}

impl Reader<'_> {
    fn skip(&mut self) {
        self.rest = self.rest.trim_start();
    }

    fn take(&mut self, symbols: &[char]) -> Option<char> {
        self.skip();
        let c = self.rest.chars().next().filter(|c| symbols.contains(c))?;
        self.rest = &self.rest[c.len_utf8()..];
        Some(c)
    }

    fn sum(&mut self, depth: usize) -> Result<f64, String> {
        if depth > 64 {
            return Err("the formula is nested too deep".into());
        }
        let mut value = self.product(depth)?;
        while let Some(c) = self.take(&['+', '-']) {
            let next = self.product(depth)?;
            value = if c == '+' { value + next } else { value - next };
        }
        Ok(value)
    }

    fn product(&mut self, depth: usize) -> Result<f64, String> {
        let mut value = self.single(depth)?;
        while let Some(c) = self.take(&['*', '/']) {
            let next = self.single(depth)?;
            if c == '/' && next == 0.0 {
                return Err("the formula divides by zero".into());
            }
            value = if c == '*' { value * next } else { value / next };
        }
        Ok(value)
    }

    fn single(&mut self, depth: usize) -> Result<f64, String> {
        if depth > 64 {
            return Err("the formula is nested too deep".into());
        }
        if self.take(&['-']).is_some() {
            return Ok(-self.single(depth + 1)?);
        }
        if self.take(&['(']).is_some() {
            let value = self.sum(depth + 1)?;
            return if self.take(&[')']).is_some() { Ok(value) } else { Err("a “)” is missing".into()) };
        }
        self.skip();
        let word = |f: fn(char) -> bool| self.rest.find(|c| !f(c)).unwrap_or(self.rest.len());
        if self.rest.starts_with(|c: char| c.is_ascii_digit() || c == '.') {
            let (number, rest) = self.rest.split_at(word(|c| c.is_ascii_digit() || c == '.'));
            self.rest = rest;
            return number.parse().map_err(|_| format!("“{number}” is not a number"));
        }
        let (name, rest) = self.rest.split_at(word(|c| c.is_alphanumeric() || c == '_'));
        if name.is_empty() {
            return Err("a number is missing".into());
        }
        self.rest = rest;
        if self.open.iter().any(|n| n == name) {
            return Err(format!("the variable “{name}” depends on itself"));
        }
        let text = self.variables.get(name).ok_or(format!("there is no variable “{name}”"))?;
        let mut open = self.open.clone();
        open.push(name.into());
        eval_in(text, self.variables, open)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vars(list: &[(&str, &str)]) -> Variables {
        list.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect()
    }

    #[test]
    fn formulas() {
        let v = vars(&[("rod", "8"), ("hole", "rod + 0.2")]);
        for (text, value) in [("95", 95.0), ("2 + 3 * 4", 14.0), ("-(1 - 3) / 4", 0.5), ("hole / 2", 4.1), (".5", 0.5)] {
            assert_eq!(eval(text, &v), Ok(value), "{text}");
        }
    }

    #[test]
    fn mistakes_are_explained() {
        let v = vars(&[("a", "b"), ("b", "a")]);
        for (text, why) in [
            ("a", "depends on itself"),
            ("c", "no variable"),
            ("", "missing"),
            ("1 2", "not a number"),
            ("1/0", "zero"),
            ("(1", "missing"),
            ("1.2.3", "not a number"),
        ] {
            assert!(eval(text, &v).unwrap_err().contains(why), "{text}: {:?}", eval(text, &v));
        }
        assert!(eval(&"(".repeat(100_000), &v).is_err());
        assert!(eval(&"-".repeat(100_000), &v).is_err());
    }
}
