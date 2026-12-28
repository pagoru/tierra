//! Settings are saved in a git repo of their own.

use serde_json::json;
use std::fs;
use tierra_cad::settings::Settings;

#[test]
fn each_change_is_a_commit_and_a_broken_file_is_kept() {
    let folder = std::env::temp_dir().join(format!("tierra-settings-{}", std::process::id()));
    let _ = fs::remove_dir_all(&folder);
    let settings = Settings::at(folder.clone());
    assert!(settings.read().unwrap().hash.is_none());
    let first = settings.set("appearance.theme", Some(json!("light"))).unwrap();
    assert_eq!(first.values["appearance.theme"], "light");
    let second = settings.set("appearance.theme", None).unwrap();
    assert!(second.values.is_empty());
    assert_ne!(first.hash, second.hash);

    fs::write(folder.join("settings.json"), "{ oops").unwrap();
    assert!(settings.set("appearance.glow", Some(json!(false))).is_err());
    assert_eq!(fs::read_to_string(folder.join("settings.json")).unwrap(), "{ oops");
    fs::remove_dir_all(&folder).unwrap();
}
