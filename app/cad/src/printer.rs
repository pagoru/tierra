//! A printer that runs Klipper, through its network API, Moonraker. See docs/moonraker.md.

use base64::{Engine, engine::general_purpose::STANDARD};
use serde::Serialize;
use serde_json::Value;
use std::sync::Mutex;
use std::time::Duration;

const QUERY: &str = "webhooks&print_stats&virtual_sdcard&extruder=temperature,target&heater_bed=temperature,target\
    &motion_report=live_position&gcode_move=speed_factor,extrude_factor";
/// The most bytes of a print file that are read for the 3D view.
const MOST_GCODE: u64 = 200 * 1024 * 1024;
/// The most moves that are drawn. A longer file leaves layers out.
const MOST_MOVES: usize = 400_000;
/// The slicer's estimate of the last file asked about: the status is asked for several times a second.
static ESTIMATE: Mutex<Option<(String, f64)>> = Mutex::new(None);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum State {
    Ready,
    Heating,
    Printing,
    Paused,
    Finished,
    Attention,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub state: State,
    /// What Klipper says is wrong.
    pub message: String,
    /// Temperature and target, in Celsius.
    pub nozzle: [f64; 2],
    pub bed: [f64; 2],
    /// The file that is printing or was printed. Empty when there is none.
    pub file: String,
    /// From 0 to 1.
    pub progress: f64,
    /// Seconds.
    pub printed: f64,
    pub left: Option<f64>,
    /// Where the nozzle is, in mm.
    pub position: [f64; 3],
    /// How far into the file the print is, in bytes.
    pub file_position: u64,
    /// Percent.
    pub speed: f64,
    pub flow: f64,
}

#[derive(Debug, Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Control {
    Pause,
    Resume,
    Cancel,
    /// Forgets a finished print.
    Clear,
}

/// The extruding moves of a print file, in the order they are printed.
#[derive(Debug, Default, Serialize)]
pub struct Toolpath {
    /// Six numbers for each move: where it starts and where it ends.
    pub moves: Vec<f32>,
    /// Where in the file each move ends, in bytes.
    pub at: Vec<u32>,
    /// The height of each layer.
    pub layers: Vec<f32>,
}

pub struct Printer {
    /// `http://host:port` of Moonraker.
    base: String,
    /// `http://host`, where the web server with the camera is.
    web: String,
}

impl Printer {
    /// `host`, `host:port` or the same after `http://`. Moonraker's port is 7125.
    pub fn at(address: &str) -> Result<Self, String> {
        let address = address.trim();
        let host = address.strip_prefix("http://").unwrap_or(address).trim_end_matches('/');
        let wrong = || format!("“{address}” is not an address such as 192.168.1.40 or mainsail.local");
        if host.is_empty() || !host.chars().all(|c| c.is_ascii_alphanumeric() || ".-_:[]".contains(c)) {
            return Err(wrong());
        }
        let port = host.rsplit_once(':').filter(|(name, _)| !name.contains(':') || name.ends_with(']'));
        let (name, port) = match port {
            Some((name, port)) => (name, port.parse::<u16>().map_err(|_| wrong())?),
            None => (host, 7125),
        };
        Ok(Self { base: format!("http://{name}:{port}"), web: format!("http://{name}") })
    }

    fn agent(seconds: u64) -> ureq::Agent {
        ureq::Agent::config_builder()
            .timeout_connect(Some(Duration::from_secs(2)))
            .timeout_global(Some(Duration::from_secs(seconds)))
            .build()
            .into()
    }

    fn bytes(url: &str, seconds: u64, most: u64) -> Result<Vec<u8>, String> {
        let mut reply = Self::agent(seconds).get(url).call().map_err(|e| format!("No answer from the printer: {e}"))?;
        reply.body_mut().with_config().limit(most).read_to_vec().map_err(|e| format!("The printer's answer was cut off: {e}"))
    }

    fn get(&self, path: &str) -> Result<Value, String> {
        let bytes = Self::bytes(&format!("{}{path}", self.base), 5, 4 << 20)?;
        let value: Value = serde_json::from_slice(&bytes).map_err(|e| format!("Not an answer from Moonraker: {e}"))?;
        value.get("result").cloned().ok_or("Not an answer from Moonraker".into())
    }

    pub fn status(&self) -> Result<Status, String> {
        let result = self.get(&format!("/printer/objects/query?{QUERY}"))?;
        let mut status = read_status(&result["status"]);
        if !status.file.is_empty() && matches!(status.state, State::Printing | State::Paused) {
            // The slicer's estimate is closer than one from the progress alone.
            let estimate = self.estimate(&status.file).filter(|&e| e > status.printed);
            status.left = estimate
                .map(|e| e - status.printed)
                .or_else(|| (status.progress > 0.01).then(|| status.printed / status.progress - status.printed));
        }
        Ok(status)
    }

    fn estimate(&self, file: &str) -> Option<f64> {
        let key = format!("{}/{file}", self.base);
        if let Some((known, seconds)) = ESTIMATE.lock().unwrap_or_else(|e| e.into_inner()).as_ref()
            && *known == key
        {
            return Some(*seconds);
        }
        let seconds = self.get(&format!("/server/files/metadata?filename={}", encode(file))).ok()?["estimated_time"].as_f64()?;
        *ESTIMATE.lock().unwrap_or_else(|e| e.into_inner()) = Some((key, seconds));
        Some(seconds)
    }

    pub fn control(&self, control: Control) -> Result<(), String> {
        let path = match control {
            Control::Pause => "/printer/print/pause",
            Control::Resume => "/printer/print/resume",
            Control::Cancel => "/printer/print/cancel",
            Control::Clear => "/printer/gcode/script?script=SDCARD_RESET_FILE",
        };
        Self::agent(30)
            .post(format!("{}{path}", self.base))
            .send_empty()
            .map(|_| ())
            .map_err(|e| format!("The printer did not do it: {e}"))
    }

    pub fn toolpath(&self, file: &str) -> Result<Toolpath, String> {
        let bytes = Self::bytes(&format!("{}/server/files/gcodes/{}", self.base, encode(file)), 120, MOST_GCODE)?;
        Ok(toolpath(&String::from_utf8_lossy(&bytes), MOST_MOVES))
    }

    /// One picture from the first camera, as a data URL. None when there is no camera.
    pub fn camera(&self) -> Result<Option<String>, String> {
        let list = self.get("/server/webcams/list")?;
        let cameras = list["webcams"].as_array().cloned().unwrap_or_default();
        let found = cameras.iter().filter(|c| c["enabled"].as_bool() != Some(false)).find_map(|c| c["snapshot_url"].as_str());
        let Some(url) = found.filter(|u| !u.is_empty()) else { return Ok(None) };
        let url = if url.starts_with("http://") { url.into() } else { format!("{}/{}", self.web, url.trim_start_matches('/')) };
        let picture = Self::bytes(&url, 5, 8 << 20)?;
        let kind = if picture.starts_with(b"\x89PNG") { "png" } else { "jpeg" };
        Ok(Some(format!("data:image/{kind};base64,{}", STANDARD.encode(picture))))
    }
}

/// For a file name in a URL.
fn encode(name: &str) -> String {
    name.bytes()
        .map(|b| match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'.' | b'-' | b'_' | b'/' => char::from(b).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}

fn read_status(of: &Value) -> Status {
    let number = |object: &str, key: &str| of[object][key].as_f64().unwrap_or(0.0);
    let text = |object: &str, key: &str| of[object][key].as_str().unwrap_or("").to_string();
    let heater = |name: &str| [number(name, "temperature"), number(name, "target")];
    let (nozzle, bed) = (heater("extruder"), heater("heater_bed"));
    let printed = number("print_stats", "print_duration");
    let mut state = match text("print_stats", "state").as_str() {
        // The print's time only counts from the first filament, so until then it is warming up.
        "printing" if printed == 0.0 && (nozzle[0] + 3.0 < nozzle[1] || bed[0] + 3.0 < bed[1]) => State::Heating,
        "printing" => State::Printing,
        "paused" => State::Paused,
        "complete" => State::Finished,
        "error" => State::Attention,
        _ => State::Ready,
    };
    let mut message = text("print_stats", "message");
    let klipper = text("webhooks", "state");
    if !klipper.is_empty() && klipper != "ready" {
        state = State::Attention;
        message = text("webhooks", "state_message");
    }
    let factor = |key: &str| of["gcode_move"][key].as_f64().unwrap_or(1.0) * 100.0;
    Status {
        state,
        message: message.trim().into(),
        nozzle,
        bed,
        file: text("print_stats", "filename"),
        progress: if state == State::Finished { 1.0 } else { number("virtual_sdcard", "progress").clamp(0.0, 1.0) },
        printed,
        left: None,
        position: std::array::from_fn(|i| of["motion_report"]["live_position"][i].as_f64().unwrap_or(0.0)),
        file_position: of["virtual_sdcard"]["file_position"].as_u64().unwrap_or(0),
        speed: factor("speed_factor"),
        flow: factor("extrude_factor"),
    }
}

/// Reads the moves that push filament out. Arcs are drawn straight.
fn toolpath(gcode: &str, most: usize) -> Toolpath {
    let (mut moves, mut at, mut layer_of) = (Vec::new(), Vec::new(), Vec::new());
    let mut layers: Vec<f32> = Vec::new();
    let (mut position, mut extruded) = ([0.0f32; 3], 0.0f32);
    let (mut relative, mut relative_e) = (false, false);
    let mut end = 0usize;
    for line in gcode.split_inclusive('\n') {
        end += line.len();
        let code = line.split(';').next().unwrap_or("");
        let mut words = code.split_ascii_whitespace();
        let Some(command) = words.next() else { continue };
        let values =
            || code.split_ascii_whitespace().skip(1).filter_map(|w| Some((w.chars().next()?, w.get(1..)?.parse::<f32>().ok()?)));
        match command {
            "G90" => (relative, relative_e) = (false, false),
            "G91" => (relative, relative_e) = (true, true),
            "M82" => relative_e = false,
            "M83" => relative_e = true,
            "G92" => {
                for (letter, value) in values() {
                    match letter {
                        'X' => position[0] = value,
                        'Y' => position[1] = value,
                        'Z' => position[2] = value,
                        'E' => extruded = value,
                        _ => {}
                    }
                }
            }
            "G0" | "G1" | "G2" | "G3" => {
                let from = position;
                let mut pushed = 0.0;
                for (letter, value) in values() {
                    let axis = match letter {
                        'X' => 0,
                        'Y' => 1,
                        'Z' => 2,
                        'E' => {
                            pushed = if relative_e { value } else { value - extruded };
                            extruded = if relative_e { extruded + value } else { value };
                            continue;
                        }
                        _ => continue,
                    };
                    position[axis] = if relative { position[axis] + value } else { value };
                }
                if pushed > 0.0 && (from[0] != position[0] || from[1] != position[1]) {
                    if layers.last().is_none_or(|&z| (z - position[2]).abs() > 0.001) {
                        layers.push(position[2]);
                    }
                    moves.push([from, position]);
                    at.push(end as u32);
                    layer_of.push(layers.len() - 1);
                }
            }
            _ => {}
        }
    }
    // Too many to draw: keep every nth layer whole.
    let every = moves.len().div_ceil(most.max(1)).max(1);
    let kept = |i: &usize| layer_of[*i] % every == 0;
    Toolpath {
        moves: (0..moves.len()).filter(kept).flat_map(|i| moves[i].into_iter().flatten()).collect(),
        at: (0..at.len()).filter(kept).map(|i| at[i]).collect(),
        layers,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    #[test]
    fn reads_an_address() {
        assert_eq!(Printer::at(" mainsail.local ").unwrap().base, "http://mainsail.local:7125");
        assert_eq!(Printer::at("http://10.0.0.2:80/").unwrap().base, "http://10.0.0.2:80");
        for wrong in ["", "a b", "host/path", "host:port", "https://host"] {
            assert!(Printer::at(wrong).is_err(), "{wrong}");
        }
    }

    #[test]
    fn says_what_the_printer_is_doing() {
        let state = |print: &str, printed: f64, nozzle: f64| {
            read_status(&json!({
                "webhooks": {"state": "ready"},
                "print_stats": {"state": print, "print_duration": printed},
                "extruder": {"temperature": nozzle, "target": 215.0},
            }))
            .state
        };
        assert_eq!(state("standby", 0.0, 20.0), State::Ready);
        assert_eq!(state("printing", 0.0, 100.0), State::Heating);
        assert_eq!(state("printing", 60.0, 215.0), State::Printing);
        assert_eq!(state("complete", 60.0, 90.0), State::Finished);
        let down = read_status(&json!({"webhooks": {"state": "shutdown", "state_message": "Heater fault\n"}}));
        assert_eq!((down.state, down.message.as_str()), (State::Attention, "Heater fault"));
    }

    #[test]
    fn follows_the_moves_that_print() {
        let gcode = "G28\nG1 Z0.2\nG1 X10 Y10\nG92 E0\nG1 X20 E1 ; side\nG1 E0.5\nM83\nG1 Z0.4\nG1 X10 E1\n";
        let path = toolpath(gcode, 100);
        assert_eq!(path.layers, [0.2, 0.4]);
        assert_eq!(path.moves, [10.0, 10.0, 0.2, 20.0, 10.0, 0.2, 20.0, 10.0, 0.4, 10.0, 10.0, 0.4]);
        assert_eq!(path.at.len(), 2);
        assert_eq!(path.at[1] as usize, gcode.len());
        // With room for one move, only every second layer stays.
        assert_eq!(toolpath(gcode, 1).at.len(), 1);
    }

    #[test]
    fn talks_to_moonraker() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = server.local_addr().unwrap().port();
        let thread = std::thread::spawn(move || {
            let replies = [
                json!({"result": {"status": {"print_stats": {"state": "printing", "filename": "a b.gcode", "print_duration": 60.0},
                    "virtual_sdcard": {"progress": 0.5}, "motion_report": {"live_position": [1.0, 2.0, 3.0, 4.0]}}}}),
                json!({"result": {"estimated_time": 200.0}}),
                json!({"result": "ok"}),
            ];
            replies
                .map(|reply| {
                    let (mut stream, _) = server.accept().unwrap();
                    let mut request = [0; 2048];
                    let read = stream.read(&mut request).unwrap();
                    let body = reply.to_string();
                    write!(stream, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len())
                        .unwrap();
                    String::from_utf8_lossy(&request[..read]).lines().next().unwrap().to_string()
                })
                .to_vec()
        });
        let printer = Printer::at(&format!("127.0.0.1:{port}")).unwrap();
        let status = printer.status().unwrap();
        assert_eq!((status.state, status.left, status.position), (State::Printing, Some(140.0), [1.0, 2.0, 3.0]));
        printer.control(Control::Pause).unwrap();
        let asked = thread.join().unwrap();
        assert!(asked[1].starts_with("GET /server/files/metadata?filename=a%20b.gcode "), "{}", asked[1]);
        assert!(asked[2].starts_with("POST /printer/print/pause "), "{}", asked[2]);
    }
}
