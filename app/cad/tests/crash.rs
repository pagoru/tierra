//! A crash inside OpenCascade is an error, not the end of the app.

use tierra_cad::solid;

#[test]
fn a_crash_is_reported_and_the_next_call_works() {
    // A bad address, and running out of stack. Twice: the handler stays.
    for deep in [false, true, false, true] {
        assert_eq!(solid::crash(deep).unwrap_err(), "OpenCascade crashed on this shape");
    }
    std::thread::spawn(|| assert!(solid::crash(true).is_err())).join().unwrap();
}
