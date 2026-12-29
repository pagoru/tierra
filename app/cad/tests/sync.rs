//! Two computers, and a folder in place of GitHub.

use serde_json::{Value, json};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tierra_cad::project::Home;
use tierra_cad::settings::Settings;
use tierra_cad::sync::{Sync, key_of};

fn bare(path: &Path) -> String {
    let done = Command::new("git").args(["init", "-q", "--bare", "-b", "main"]).arg(path).status().unwrap();
    assert!(done.success());
    path.to_string_lossy().into()
}

struct Computer {
    home: Home,
    settings: Settings,
    sync: Sync,
}

impl Computer {
    fn new(root: &Path, name: &str, repository: &str) -> Self {
        let folder: PathBuf = root.join(name);
        let sync = Sync::at(folder.join("config"));
        sync.configure(true, repository).unwrap();
        Self { home: Home::at(folder.join("projects")), settings: Settings::at(folder.join("config")), sync }
    }

    fn run(&self) {
        self.sync.run(&self.home.with_repos().unwrap()).unwrap();
    }

    fn value(&self, key: &str) -> Value {
        self.settings.read().unwrap().values.get(key).cloned().unwrap_or(Value::Null)
    }
}

#[test]
fn settings_and_projects_follow_to_the_other_computer() {
    let root = std::env::temp_dir().join(format!("tierra-sync-{}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    fs::create_dir_all(&root).unwrap();
    let repository = bare(&root.join("settings.git"));
    let origin = bare(&root.join("part.git"));
    let one = Computer::new(&root, "one", &repository);
    let two = Computer::new(&root, "two", &repository);

    one.settings.set("appearance.theme", Some(json!("light"))).unwrap();
    two.settings.set("units.length", Some(json!("in"))).unwrap();
    two.settings.set_local("printer.address", Some(json!("mini.local"))).unwrap();
    let id = one.home.create("Part", "").unwrap();
    let repo = one.home.repo_of(&id).unwrap();
    repo.set_origin(Some(&origin)).unwrap();
    repo.push().unwrap();

    one.run();
    two.run();
    one.run();
    for computer in [&one, &two] {
        assert_eq!(computer.value("appearance.theme"), "light");
        assert_eq!(computer.value("units.length"), "in");
    }
    assert_eq!(one.value("printer.address"), Value::Null);

    let shared = two.sync.state(&[]).projects;
    assert_eq!(shared.len(), 1);
    assert_eq!(shared[0].key, key_of(&origin).unwrap());
    let there = two.home.clone_shared(&shared[0].key, &shared[0].name).unwrap();

    // A change on one side arrives; on both, the remote's stays and ours becomes a branch.
    repo.branch("try").unwrap();
    repo.push().unwrap();
    let other = two.home.repo_of(&there).unwrap();
    other.fetch().unwrap();
    assert!(other.take("two").unwrap().is_empty());
    assert!(other.branches().unwrap().contains(&"try".to_string()));
    for (repo, text) in [(&repo, "one"), (&other, "two")] {
        repo.switch("main").unwrap();
        fs::write(repo.dir.join(".gitignore"), text).unwrap();
        repo.commit(text).unwrap();
    }
    repo.push().unwrap();
    other.fetch().unwrap();
    assert_eq!(other.take("two").unwrap(), ["from-two"]);
    assert_eq!(fs::read_to_string(other.dir.join(".gitignore")).unwrap(), "one");

    // Both change the same setting: one value wins everywhere, and the other is noted.
    one.settings.set("appearance.theme", Some(json!("dark"))).unwrap();
    two.settings.set("appearance.theme", Some(json!("darcula"))).unwrap();
    one.run();
    two.run();
    one.run();
    assert_eq!(one.value("appearance.theme"), two.value("appearance.theme"));
    assert_eq!(two.sync.state(&[]).notes.len(), 1);

    // Taken off the list, it stays off, also where the project is.
    two.sync.forget(&shared[0].key).unwrap();
    two.run();
    one.run();
    one.run();
    assert!(one.sync.state(&[]).projects.is_empty());
    fs::remove_dir_all(&root).unwrap();
}
