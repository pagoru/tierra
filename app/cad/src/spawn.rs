//! How other programs are started. An AppImage points variables such as `LD_LIBRARY_PATH` at its own
//! libraries, which can break the system's `git`. Tierra keeps them for its window, and what it starts
//! gets them taken out. The same as in Brisa.

use std::env;
use std::ffi::{OsStr, OsString};
use std::path::Path;
use std::process::Command;
use std::sync::LazyLock;

/// Set by the AppImage and about it alone.
const ITS_OWN: [&str; 6] = ["APPDIR", "APPIMAGE", "ARGV0", "OWD", "GDK_BACKEND", "GTK_THEME"];

/// A variable, and its new value. None removes it.
type Change = (OsString, Option<OsString>);

static CHANGES: LazyLock<Vec<Change>> = LazyLock::new(|| match appdir() {
    Some(appdir) => changes(env::vars_os(), Path::new(&appdir)),
    None => Vec::new(),
});

/// The folder of the AppImage this process runs from. Not one inherited from another program.
fn appdir() -> Option<OsString> {
    let appdir = env::var_os("APPDIR")?;
    let real = std::fs::canonicalize(&appdir).ok()?;
    env::current_exe().ok()?.starts_with(real).then_some(appdir)
}

/// Takes every entry inside `appdir` out of the lists in `variables`.
fn changes(variables: impl Iterator<Item = (OsString, OsString)>, appdir: &Path) -> Vec<Change> {
    variables
        .filter_map(|(name, value)| {
            if ITS_OWN.iter().any(|own| name == *own) {
                return Some((name, None));
            }
            if !env::split_paths(&value).any(|entry| entry.starts_with(appdir)) {
                return None;
            }
            // An empty entry, as in `lib:`, would mean the current folder.
            let kept = env::split_paths(&value).filter(|e| !e.as_os_str().is_empty() && !e.starts_with(appdir));
            let kept = env::join_paths(kept).ok().filter(|kept| !kept.is_empty());
            Some((name, kept))
        })
        .collect()
}

/// Use instead of [`Command::new`].
pub fn command(program: impl AsRef<OsStr>) -> Command {
    let mut command = Command::new(program);
    for (name, value) in CHANGES.iter() {
        match value {
            Some(value) => command.env(name, value),
            None => command.env_remove(name),
        };
    }
    command
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn takes_the_appimage_out_of_the_environment() {
        let appdir = "/tmp/.mount_Tierra.abc";
        let variables = [
            ("LD_LIBRARY_PATH", "{}/usr/lib/:{}/lib64/:"),
            ("PATH", "{}/usr/bin/:/usr/local/bin:/usr/bin"),
            ("APPDIR", "{}"),
            ("HOME", "/home/me"),
            ("NEIGHBOR", "{}-other/lib:"),
        ]
        .map(|(name, value)| (name.into(), value.replace("{}", appdir).into()));
        let changed = changes(variables.into_iter(), Path::new(appdir));
        let want: Vec<Change> = vec![
            ("LD_LIBRARY_PATH".into(), None),
            ("PATH".into(), Some("/usr/local/bin:/usr/bin".into())),
            ("APPDIR".into(), None),
        ];
        assert_eq!(changed, want);
    }
}
