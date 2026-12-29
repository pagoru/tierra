//! What an app opened from Finder or the Dock needs on macOS. Linux has the `tierra` command for this.

use std::env;
use std::path::PathBuf;
use tierra_cad::update::Updates;

/// Call first in `main`, while there is one thread.
pub fn prepare() {
    // An app opened from the Dock does not see Homebrew, where `gh` is.
    let path = env::var_os("PATH").unwrap_or_default();
    let homebrew = ["/opt/homebrew/bin", "/usr/local/bin"].map(PathBuf::from);
    let all = env::split_paths(&path).chain(homebrew);
    if let Ok(path) = env::join_paths(all) {
        // SAFETY: no other thread exists yet.
        unsafe { env::set_var("PATH", path) };
    }
    let Some(app) = bundle() else { return };
    // The one to replace on update. One running from a disk image stays as it is.
    let place = app.to_string_lossy();
    if place.starts_with("/Volumes/") || place.contains("/AppTranslocation/") {
        return;
    }
    // SAFETY: no other thread exists yet.
    unsafe { env::set_var("TIERRA_APP", &app) };
    // A packaged app says what it is, so one dragged out of a .dmg updates too.
    let package = app.join("Contents/Resources/package");
    if package.is_dir() {
        let updates = Updates::find();
        if updates.register(&package).is_ok() {
            updates.in_background();
        }
    }
}

/// The `Tierra.app` this process runs from.
fn bundle() -> Option<PathBuf> {
    let exe = env::current_exe().ok()?;
    let app = exe.parent()?.parent()?.parent()?;
    app.extension().is_some_and(|e| e == "app").then(|| app.to_path_buf())
}
