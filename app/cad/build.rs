use std::path::{Path, PathBuf};

/// Where OpenCascade's headers are: OCCT_ROOT, or where Linux distributions put them.
fn headers() -> PathBuf {
    println!("cargo:rerun-if-env-changed=OCCT_ROOT");
    let root = std::env::var("OCCT_ROOT").ok();
    let places = [
        root.map(|r| format!("{r}/include/opencascade")),
        Some("/usr/include/opencascade".into()),
        Some("/usr/local/include/opencascade".into()),
    ];
    places
        .into_iter()
        .flatten()
        .map(PathBuf::from)
        .find(|p| p.join("Standard_Version.hxx").exists())
        .expect("OpenCascade headers not found: see docs/development.md, or set OCCT_ROOT")
}

/// 7.8 renamed the libraries that read and write files.
fn has_new_names(headers: &Path) -> bool {
    let text = std::fs::read_to_string(headers.join("Standard_Version.hxx")).unwrap_or_default();
    let number = |name: &str| {
        text.lines().find_map(|l| l.strip_prefix("#define ")?.trim().strip_prefix(name)?.trim().parse::<u32>().ok()).unwrap_or(0)
    };
    (number("OCC_VERSION_MAJOR"), number("OCC_VERSION_MINOR")) >= (7, 8)
}

fn main() {
    let headers = headers();
    println!("cargo:rerun-if-changed=occ/occ.cpp");
    println!("cargo:rerun-if-changed=occ/geo.inc");
    println!("cargo:rerun-if-changed=occ/fab.inc");
    if let Ok(root) = std::env::var("OCCT_ROOT") {
        println!("cargo:rustc-link-search=native={root}/lib");
    }
    cc::Build::new()
        .cpp(true)
        .std("c++17")
        .file("occ/occ.cpp")
        .include(&headers)
        .flag_if_supported("-Wno-deprecated-declarations")
        .compile("tierra_occ");
    let files: &[&str] = if has_new_names(&headers) {
        &["TKDESTEP", "TKDESTL", "TKXSBase"]
    } else {
        &["TKSTEP", "TKSTEPBase", "TKSTEPAttr", "TKSTEP209", "TKSTL", "TKXSBase"]
    };
    let geometry = [
        "TKFillet",
        "TKOffset",
        "TKBool",
        "TKBO",
        "TKPrim",
        "TKShHealing",
        "TKMesh",
        "TKTopAlgo",
        "TKGeomAlgo",
        "TKBRep",
        "TKGeomBase",
        "TKG3d",
        "TKG2d",
        "TKMath",
        "TKernel",
    ];
    for lib in files.iter().chain(&geometry) {
        println!("cargo:rustc-link-lib=dylib={lib}");
    }
}
