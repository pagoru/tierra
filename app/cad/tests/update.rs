//! Updates, with a `gh` and a `tierra` that only pretend.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use tierra_cad::update::Updates;

fn script(path: &Path, body: &str) {
    fs::write(path, format!("#!/bin/sh\n{body}\n")).unwrap();
    fs::set_permissions(path, fs::Permissions::from_mode(0o755)).unwrap();
}

#[test]
fn a_newer_release_is_found_and_installed() {
    let home = std::env::temp_dir().join(format!("tierra-update-{}", std::process::id()));
    let _ = fs::remove_dir_all(&home);
    let share = home.join(".local/share/tierra");
    fs::create_dir_all(&share).unwrap();
    fs::create_dir_all(home.join(".local/bin")).unwrap();
    assert!(Updates::at(home.clone(), "gh".into()).check("stable").is_err());

    fs::write(share.join("version"), "v0.1.0\n").unwrap();
    fs::write(share.join("repository"), "me/tierra\n").unwrap();
    let gh = home.join("gh");
    script(
        &gh,
        r#"case "$*" in
"release view -R"*) echo v0.2.0 ;;
*commits/v0.1.0*) echo bbb ;;
*) printf 'aaa\t2026-02-02T00:00:00Z\tNewer\nbbb\t2026-01-01T00:00:00Z\tOlder\n' ;;
esac"#,
    );
    script(&home.join(".local/bin/tierra"), &format!("echo v0.2.0 >'{}'", share.join("version").display()));
    let updates = Updates::at(home.clone(), gh);
    let latest = updates.check("stable").unwrap();
    assert!(latest.available);
    assert_eq!(latest.changes.iter().map(|c| c.new).collect::<Vec<_>>(), [true, false]);
    assert!(!updates.ready());
    updates.start("stable").unwrap();
    assert!(updates.ready());
    assert_eq!(updates.installed(), "v0.2.0");
    fs::remove_dir_all(&home).unwrap();
}

#[test]
fn canary_is_the_last_commit_of_master_built_or_not() {
    let home = std::env::temp_dir().join(format!("tierra-canary-{}", std::process::id()));
    let _ = fs::remove_dir_all(&home);
    let share = home.join(".local/share/tierra");
    fs::create_dir_all(&share).unwrap();
    fs::write(share.join("version"), "old\n").unwrap();
    fs::write(share.join("repository"), "me/tierra\n").unwrap();
    let gh = home.join("gh");
    let check = |changed: &str| {
        script(
            &gh,
            &format!(
                r#"case "$*" in
"release view canary"*) echo built ;;
*commits/master*) echo tip ;;
*compare/built...tip*) echo {changed} ;;
*) echo ;;
esac"#
            ),
        );
        Updates::at(home.clone(), gh.clone()).check("canary").unwrap()
    };
    let code = check("app/cad/src/lib.rs");
    assert_eq!((code.name.as_str(), code.built), ("canary tip", false));
    let docs = check("docs/releases.md");
    assert_eq!((docs.name.as_str(), docs.built), ("canary built", true));
    fs::remove_dir_all(&home).unwrap();
}
