// No console window on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! The window. Each command hands over to the CAD core in ../cad.

use base64::{Engine, engine::general_purpose::STANDARD};
use std::collections::{BTreeMap, HashMap};
use std::sync::Mutex;
use tauri::{Manager, State, WebviewWindow, WindowEvent};
use tierra_cad::command::Command;
use tierra_cad::filament::Spool;
use tierra_cad::github::Account;
use tierra_cad::issues::{Board, Draft, Edit, Filed, Issues};
use tierra_cad::model::{Document, Feature, MATERIALS, View};
use tierra_cad::picture::Picture;
use tierra_cad::printer::{Control, Printer, Status, Toolpath};
use tierra_cad::project::{Card, Details, Format, Happening, Home, Place, Preview, Scripted, Snapshot};
use tierra_cad::repo::Tag;
use tierra_cad::script::{Call, Event, Menus, Motion, Sources, Views};
use tierra_cad::settings::{Settings, Stored};
use tierra_cad::steps::Area;
use tierra_cad::sync::{Note, State as SyncState, Sync};
use tierra_cad::update::{Latest, Updates};
use tierra_cad::value::{Variables, eval};

#[cfg(target_os = "macos")]
mod mac;

/// One at a time: two changes to the same repo must not cross.
struct App(Mutex<Home>);

type Reply<T> = Result<T, String>;

impl App {
    fn with<T>(&self, run: impl FnOnce(&Home) -> Reply<T>) -> Reply<T> {
        run(&self.0.lock().unwrap_or_else(|e| e.into_inner()))
    }
}

#[tauri::command(async)]
fn projects(app: State<App>) -> Reply<Vec<Card>> {
    app.with(|h| h.projects())
}

#[tauri::command(async)]
fn preview(app: State<App>, id: String) -> Reply<(Document, Vec<View>)> {
    app.with(|h| h.preview(&id))
}

#[tauri::command(async)]
fn look(app: State<App>, id: String, hash: String) -> Reply<(Document, Vec<View>)> {
    app.with(|h| h.look(&id, &hash))
}

#[tauri::command(async)]
fn restore(app: State<App>, id: String, seen: String, hash: String) -> Reply<Snapshot> {
    app.with(|h| h.restore(&id, &seen, &hash))
}

#[tauri::command(async)]
fn branch_at(app: State<App>, id: String, hash: String, name: String) -> Reply<Snapshot> {
    app.with(|h| h.branch_at(&id, &hash, &name))
}

#[tauri::command(async)]
fn create(app: State<App>, details: Details, place: Place) -> Reply<String> {
    app.with(|h| h.create_in(&details, &place))
}

#[tauri::command(async)]
fn configure(app: State<App>, id: String, details: Details, place: Place) -> Reply<()> {
    app.with(|h| h.configure(&id, &details, &place))
}

/// Asked of GitHub without holding the projects, which may take a while.
#[tauri::command(async)]
fn repos() -> Reply<Account> {
    tierra_cad::github::account(&tierra_cad::github::program())
}

#[tauri::command(async)]
fn open(app: State<App>, sync: State<Syncing>, id: String) -> Reply<Snapshot> {
    // Not waited for while a sync runs: the project is added at the next one.
    if let (Some(origin), Ok(sync)) = (app.with(|h| h.repo_of(&id))?.origin(), sync.0.try_lock()) {
        sync.opened(&origin)?;
    }
    app.with(|h| h.open(&id))
}

#[tauri::command(async)]
fn run(app: State<App>, id: String, seen: String, command: Command) -> Reply<Snapshot> {
    app.with(|h| h.run(&id, &seen, command))
}

#[tauri::command(async)]
fn add_image(app: State<App>, id: String, seen: String, image: Picture, data: String) -> Reply<Snapshot> {
    app.with(|h| h.add_image(&id, &seen, image, &data))
}

#[tauri::command(async)]
fn image(app: State<App>, id: String, file: String) -> Reply<String> {
    app.with(|h| h.image(&id, &file))
}

#[tauri::command(async)]
fn try_out(app: State<App>, id: String, command: Command) -> Reply<Preview> {
    app.with(|h| h.try_out(&id, command))
}

#[tauri::command(async)]
fn derived(app: State<App>, id: String, part: String, hash: Option<String>) -> Reply<Feature> {
    app.with(|h| h.derived(&id, &part, hash.as_deref()))
}

#[tauri::command(async)]
fn sources(app: State<App>, id: String) -> Reply<(Document, Vec<Tag>)> {
    app.with(|h| h.sources(&id))
}

#[tauri::command(async)]
fn without(app: State<App>, id: String, sketch: String) -> Reply<(Document, Vec<View>)> {
    app.with(|h| h.without(&id, &sketch))
}

#[tauri::command(async)]
fn script_feature(
    app: State<App>,
    id: String,
    seen: String,
    part: String,
    index: Option<usize>,
    file: String,
    values: BTreeMap<String, String>,
) -> Reply<Snapshot> {
    app.with(|h| h.script_feature(&id, &seen, &part, index, &file, &values))
}

#[tauri::command(async)]
fn script_motion(app: State<App>, id: String, file: String) -> Reply<Motion> {
    app.with(|h| h.script_motion(&id, &file))
}

#[tauri::command(async)]
fn scripts(app: State<App>, id: String, part: Option<String>) -> Reply<Menus> {
    app.with(|h| h.scripts(&id, part.as_deref()))
}

#[tauri::command(async)]
fn start_scripts(app: State<App>, id: String) -> Reply<String> {
    app.with(|h| h.start_scripts(&id)).map(|p| p.to_string_lossy().into())
}

#[tauri::command(async)]
fn script_views(
    app: State<App>,
    id: String,
    tab: String,
    part: Option<String>,
    states: HashMap<String, serde_json::Value>,
) -> Reply<Views> {
    app.with(|h| h.script_views(&id, &tab, part.as_deref(), &states))
}

#[tauri::command(async)]
fn view_event(app: State<App>, id: String, seen: String, event: Event) -> Reply<Happening> {
    app.with(|h| h.view_event(&id, &seen, &event))
}

#[tauri::command(async)]
fn script_sources(app: State<App>, id: String) -> Reply<Sources> {
    app.with(|h| h.script_sources(&id))
}

#[tauri::command(async)]
fn write_script(app: State<App>, id: String, seen: String, name: String, text: Option<String>) -> Reply<Snapshot> {
    app.with(|h| h.write_script(&id, &seen, &name, text.as_deref()))
}

#[tauri::command(async)]
fn run_script(app: State<App>, id: String, seen: String, call: Call) -> Reply<Scripted> {
    app.with(|h| h.run_script(&id, &seen, &call))
}

#[tauri::command(async)]
fn roll(app: State<App>, id: String, seen: String, area: Area, to: usize) -> Reply<Snapshot> {
    app.with(|h| h.roll(&id, &seen, area, to))
}

#[tauri::command(async)]
fn tag(app: State<App>, id: String, seen: String, name: String) -> Reply<Snapshot> {
    app.with(|h| h.tag(&id, &seen, &name))
}

#[tauri::command(async)]
fn tag_at(app: State<App>, id: String, hash: String, name: String) -> Reply<Snapshot> {
    app.with(|h| h.tag_at(&id, &hash, &name))
}

#[tauri::command(async)]
fn duplicate(app: State<App>, id: String) -> Reply<String> {
    app.with(|h| h.duplicate(&id))
}

#[tauri::command(async)]
fn delete(app: State<App>, id: String) -> Reply<()> {
    app.with(|h| h.delete(&id))
}

/// Shows the folder of a project in the file manager.
#[tauri::command(async)]
fn open_folder(app: State<App>, id: String) -> Reply<()> {
    let folder = app.with(|h| h.folder_of(&id))?;
    let mut child = tierra_cad::spawn::command(if cfg!(target_os = "macos") { "open" } else { "xdg-open" })
        .arg(folder)
        .spawn()
        .map_err(|e| format!("the folder could not be opened: {e}"))?;
    std::thread::spawn(move || child.wait());
    Ok(())
}

/// GTK is only used on the main thread, which is where a command that is not async runs.
#[cfg(target_os = "linux")]
#[tauri::command]
fn copy_text(text: String) {
    gtk::Clipboard::get(&gtk::gdk::SELECTION_CLIPBOARD).set_text(&text);
}

#[cfg(target_os = "macos")]
#[tauri::command]
fn copy_text(text: String) {
    use std::io::Write;
    // An app opened from the Dock has no locale, and pbcopy would garble anything that is not ASCII.
    let Ok(mut child) = tierra_cad::spawn::command("pbcopy").env("LC_CTYPE", "UTF-8").stdin(std::process::Stdio::piped()).spawn()
    else {
        return;
    };
    if let Some(mut to) = child.stdin.take() {
        let _ = to.write_all(text.as_bytes());
    }
    let _ = child.wait();
}

#[tauri::command(async)]
fn branch_from(app: State<App>, id: String, tag: String) -> Reply<Snapshot> {
    app.with(|h| h.branch_from(&id, &tag))
}

#[tauri::command(async)]
fn switch(app: State<App>, id: String, branch: String) -> Reply<Snapshot> {
    app.with(|h| h.switch(&id, &branch))
}

#[tauri::command(async)]
fn open_version(app: State<App>, id: String, hash: String) -> Reply<Snapshot> {
    app.with(|h| h.open_version(&id, &hash))
}

#[tauri::command(async)]
fn branch(app: State<App>, id: String, name: String) -> Reply<Snapshot> {
    app.with(|h| h.branch(&id, &name))
}

#[tauri::command(async)]
fn export(app: State<App>, id: String, part: Option<String>, format: Format) -> Reply<String> {
    app.with(|h| h.export(&id, part.as_deref(), format)).map(|p| p.to_string_lossy().into())
}

#[tauri::command(async)]
fn settings(settings: State<Mutex<Settings>>) -> Reply<Stored> {
    settings.lock().unwrap_or_else(|e| e.into_inner()).read()
}

/// `value` left out puts the setting back to its default.
#[tauri::command(async)]
fn set_setting(settings: State<Mutex<Settings>>, key: String, value: Option<serde_json::Value>) -> Reply<Stored> {
    settings.lock().unwrap_or_else(|e| e.into_inner()).set(&key, value)
}

#[tauri::command(async)]
fn spools(settings: State<Mutex<Settings>>) -> Reply<Vec<Spool>> {
    tierra_cad::filament::read(settings.lock().unwrap_or_else(|e| e.into_inner()).folder())
}

#[tauri::command(async)]
fn save_spool(settings: State<Mutex<Settings>>, spool: Spool) -> Reply<Vec<Spool>> {
    tierra_cad::filament::save(settings.lock().unwrap_or_else(|e| e.into_inner()).folder(), spool)
}

#[tauri::command(async)]
fn remove_spool(settings: State<Mutex<Settings>>, spool: String) -> Reply<Vec<Spool>> {
    tierra_cad::filament::remove(settings.lock().unwrap_or_else(|e| e.into_inner()).folder(), &spool)
}

#[tauri::command(async)]
fn use_filament(settings: State<Mutex<Settings>>, spool: String, what: String, grams: f64) -> Reply<Vec<Spool>> {
    tierra_cad::filament::take(settings.lock().unwrap_or_else(|e| e.into_inner()).folder(), &spool, &what, grams)
}

/// `value` left out goes back to the value that all computers share.
#[tauri::command(async)]
fn set_local_setting(settings: State<Mutex<Settings>>, key: String, value: Option<serde_json::Value>) -> Reply<Stored> {
    settings.lock().unwrap_or_else(|e| e.into_inner()).set_local(&key, value)
}

/// One sync at a time.
struct Syncing(Mutex<Sync>);

#[derive(serde::Serialize)]
struct Synced {
    /// Projects that got changes from another computer.
    updated: Vec<String>,
    /// Why it did not end well.
    problem: Option<String>,
    state: SyncState,
}

#[tauri::command(async)]
fn sync_state(app: State<App>, sync: State<Syncing>) -> Reply<SyncState> {
    let local = app.with(|h| h.with_repos())?;
    Ok(sync.0.lock().unwrap_or_else(|e| e.into_inner()).state(&local))
}

/// The network is waited for without holding the projects or the settings.
#[tauri::command(async)]
fn sync_now(app: State<App>, settings: State<Mutex<Settings>>, sync: State<Syncing>) -> Reply<Synced> {
    let sync = sync.0.lock().unwrap_or_else(|e| e.into_inner());
    let mut updated = Vec::new();
    let mut problems = Vec::new();
    if sync.config().enabled {
        let local = app.with(|h| h.with_repos())?;
        let done = sync.fetch().and_then(|()| {
            let ready = {
                let _held = settings.lock().unwrap_or_else(|e| e.into_inner());
                sync.merge(&local)?
            };
            sync.send(ready)
        });
        problems.extend(done.err());
        let computer = computer();
        for project in &local {
            let fetched = app.with(|h| h.repo_of(&project.id)).and_then(|repo| repo.fetch());
            let taken = fetched.and_then(|()| {
                app.with(|h| {
                    let repo = h.repo_of(&project.id)?;
                    let before = repo.position()?.hash;
                    let kept = repo.take(&computer)?;
                    if repo.position()?.hash != before {
                        updated.push(project.id.clone());
                    }
                    Ok(kept)
                })
            });
            match taken {
                Ok(kept) => sync.note(
                    kept.into_iter()
                        .map(|branch| Note {
                            key: format!("branch:{}:{branch}", project.id),
                            kind: "branch".into(),
                            name: project.name.clone(),
                            kept: project.id.clone().into(),
                            other: branch.into(),
                        })
                        .collect(),
                )?,
                Err(why) => problems.push(format!("{}: {why}", project.name)),
            }
        }
    }
    let local = app.with(|h| h.with_repos())?;
    Ok(Synced { updated, problem: problems.into_iter().next(), state: sync.state(&local) })
}

/// The name of this computer, fit for a branch.
fn computer() -> String {
    let name = std::fs::read_to_string("/proc/sys/kernel/hostname").ok().or_else(|| {
        let out = tierra_cad::spawn::command("hostname").output().ok()?;
        String::from_utf8(out.stdout).ok()
    });
    let plain: String = name
        .unwrap_or_default()
        .trim()
        .split('.')
        .next()
        .unwrap_or_default()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .collect();
    let plain = plain.trim_matches('-');
    if plain.is_empty() { "this-computer".into() } else { plain.to_ascii_lowercase() }
}

#[tauri::command(async)]
fn sync_configure(sync: State<Syncing>, enabled: bool, repository: String) -> Reply<()> {
    sync.0.lock().unwrap_or_else(|e| e.into_inner()).configure(enabled, &repository)
}

#[tauri::command(async)]
fn sync_dismiss(sync: State<Syncing>, key: String) -> Reply<()> {
    sync.0.lock().unwrap_or_else(|e| e.into_inner()).dismiss(&key)
}

#[tauri::command(async)]
fn sync_forget(sync: State<Syncing>, key: String) -> Reply<()> {
    sync.0.lock().unwrap_or_else(|e| e.into_inner()).forget(&key)
}

#[tauri::command(async)]
fn sync_clone(app: State<App>, key: String, name: String) -> Reply<String> {
    app.with(|h| h.clone_shared(&key, &name))
}

#[tauri::command(async)]
fn sync_create_repository() -> Reply<String> {
    tierra_cad::github::settings_repo(&tierra_cad::github::program())
}

#[tauri::command(async)]
fn sync_visibility(repository: String) -> Option<String> {
    tierra_cad::github::visibility(&tierra_cad::github::program(), &repository)
}

#[tauri::command(async)]
fn issues_board(issues: State<Mutex<Issues>>, fetch: bool) -> Reply<Board> {
    issues.lock().unwrap_or_else(|e| e.into_inner()).board(fetch)
}

#[tauri::command(async)]
fn issues_create(issues: State<Mutex<Issues>>, updates: State<Updates>, draft: Draft) -> Reply<Filed> {
    let (version, system) = (updates.installed(), tierra_cad::issues::system());
    issues.lock().unwrap_or_else(|e| e.into_inner()).create(&draft, &version, &system)
}

#[tauri::command(async)]
fn issues_update(issues: State<Mutex<Issues>>, edit: Edit) -> Reply<Filed> {
    issues.lock().unwrap_or_else(|e| e.into_inner()).update(&edit)
}

/// What an issue says about this computer, to show before it is filed.
#[tauri::command]
fn issues_image(issues: State<Mutex<Issues>>, link: String) -> Reply<String> {
    issues.lock().unwrap_or_else(|e| e.into_inner()).image(&link)
}

/// The screenshot on the clipboard, as a data URL. WebKitGTK's paste event leaves pictures out.
/// GTK is only used on the main thread, which is where a command that is not async runs.
#[cfg(target_os = "linux")]
#[tauri::command]
fn clipboard_image() -> Reply<Option<String>> {
    let Some(picture) = gtk::Clipboard::get(&gtk::gdk::SELECTION_CLIPBOARD).wait_for_image() else { return Ok(None) };
    let png = picture.save_to_bufferv("png", &[]).map_err(|e| format!("The picture could not be read: {e}"))?;
    Ok(Some(format!("data:image/png;base64,{}", STANDARD.encode(png))))
}

/// macOS's paste event has the picture already.
#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn clipboard_image() -> Reply<Option<String>> {
    Ok(None)
}

#[tauri::command]
fn issues_environment(updates: State<Updates>) -> String {
    format!("Tierra {} · {}", updates.installed(), tierra_cad::issues::system())
}

#[tauri::command]
fn update_installed(updates: State<Updates>) -> String {
    updates.installed()
}

/// Whether a newer version replaced this one while it was running.
#[tauri::command]
fn update_ready(updates: State<Updates>) -> bool {
    updates.ready()
}

#[tauri::command(async)]
fn update_check(updates: State<Updates>, channel: String) -> Reply<Latest> {
    updates.check(&channel)
}

#[tauri::command(async)]
fn update_start(updates: State<Updates>, channel: String) -> Reply<()> {
    updates.start(&channel)
}

#[tauri::command]
fn update_restart(app: tauri::AppHandle, updates: State<Updates>) -> Reply<()> {
    updates.reopen()?;
    for window in app.webview_windows().values() {
        end_web_process(window);
    }
    app.exit(0);
    Ok(())
}

/// Kills the page's process before the window goes. Left to exit by itself, it can crash inside
/// the NVIDIA driver, which the desktop reports as a crash. It holds nothing to save: every change
/// is written by this process.
fn end_web_process(window: &WebviewWindow) {
    #[cfg(not(target_os = "linux"))]
    let _ = window;
    #[cfg(target_os = "linux")]
    {
        use webkit2gtk::WebViewExt;
        // If this fails the window still closes, as it did before.
        let _ = window.with_webview(|w| w.inner().terminate_web_process());
    }
}

/// The numbers behind typed values, for the sketch on screen.
#[tauri::command]
fn evaluate(variables: Variables, values: Vec<String>) -> Vec<Reply<f64>> {
    values.iter().map(|text| eval(text, &variables)).collect()
}

#[tauri::command]
fn materials() -> Vec<(&'static str, f64)> {
    MATERIALS.to_vec()
}

/// The printer is asked without holding anything else: it may take a while to answer.
#[tauri::command(async)]
fn printer_status(address: String) -> Reply<Status> {
    Printer::at(&address)?.status()
}

#[tauri::command(async)]
fn printer_control(address: String, control: Control) -> Reply<()> {
    Printer::at(&address)?.control(control)
}

#[tauri::command(async)]
fn printer_toolpath(address: String, file: String) -> Reply<Toolpath> {
    Printer::at(&address)?.toolpath(&file)
}

#[tauri::command(async)]
fn printer_camera(address: String) -> Reply<Option<String>> {
    Printer::at(&address)?.camera()
}

/// A part built from other parts builds them on the way, and OpenCascade needs much stack of its own: the
/// 2 MiB that threads get otherwise ran out, which crashed the app. Only what is used takes memory.
const STACK: usize = 64 << 20;

fn main() {
    // Before any thread is started: it changes the environment.
    #[cfg(target_os = "macos")]
    mac::prepare();
    let preferences = Settings::find().expect("Tierra needs a home folder");
    let home = Home::find().expect("Tierra needs a home folder").sharing(preferences.folder().into());
    let sync = Syncing(Mutex::new(Sync::at(preferences.folder().into())));
    // Where the commands run. Kept until the app ends.
    let runtime = tokio::runtime::Builder::new_multi_thread().thread_stack_size(STACK).enable_all().build().expect("threads");
    tauri::async_runtime::set(runtime.handle().clone());
    tauri::Builder::default()
        .manage(sync)
        .manage(App(Mutex::new(home)))
        .manage(Mutex::new(preferences))
        .manage(Updates::find())
        .manage(Mutex::new(Issues::find().expect("Tierra needs a home folder")))
        .on_window_event(|window, event| {
            if matches!(event, WindowEvent::CloseRequested { .. })
                && let Some(window) = window.get_webview_window(window.label())
            {
                end_web_process(&window);
            }
        })
        .invoke_handler(tauri::generate_handler![
            projects,
            preview,
            create,
            configure,
            repos,
            open,
            run,
            try_out,
            add_image,
            image,
            without,
            derived,
            sources,
            scripts,
            script_motion,
            script_feature,
            start_scripts,
            run_script,
            script_views,
            view_event,
            script_sources,
            write_script,
            roll,
            tag,
            tag_at,
            duplicate,
            delete,
            open_folder,
            copy_text,
            branch_from,
            look,
            restore,
            branch_at,
            switch,
            open_version,
            branch,
            export,
            evaluate,
            materials,
            settings,
            set_setting,
            set_local_setting,
            sync_state,
            sync_now,
            sync_configure,
            sync_dismiss,
            sync_forget,
            sync_clone,
            sync_create_repository,
            sync_visibility,
            spools,
            save_spool,
            remove_spool,
            use_filament,
            issues_board,
            issues_create,
            issues_update,
            issues_environment,
            issues_image,
            clipboard_image,
            update_installed,
            update_ready,
            update_check,
            update_start,
            update_restart,
            printer_status,
            printer_control,
            printer_toolpath,
            printer_camera
        ])
        .run(tauri::generate_context!())
        .expect("Tierra could not start");
}
