#!/bin/sh
# Builds tierra-slice and the MINI+ settings. Usage: app/slicer/build.sh <work folder>
# Needs the packages in apt.txt. Takes about 10 minutes on 4 cores.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"
work=$(cd "$1" && pwd)
prefix=$work/prefix
cd "$work"

fetch() { # url folder
    [ -d "$2" ] && return
    curl -sSfL "$1" -o "$2.tar.gz"
    mkdir "$2"
    tar -xzf "$2.tar.gz" -C "$2" --strip-components=1
}
fetch https://github.com/prusa3d/PrusaSlicer/archive/refs/tags/version_2.9.8.tar.gz prusaslicer
fetch https://github.com/atomicobject/heatshrink/archive/refs/tags/v0.4.1.tar.gz heatshrink
fetch https://github.com/prusa3d/libbgcode/archive/167c8e19a26e74de42bbb3622480ee04a9420394.tar.gz libbgcode

cp prusaslicer/deps/+heatshrink/CMakeLists.txt prusaslicer/deps/+heatshrink/Config.cmake.in heatshrink/
cmake -S heatshrink -B build-heatshrink -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$prefix"
cmake --build build-heatshrink -j --target install
cmake -S libbgcode -B build-libbgcode -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$prefix" \
    -DCMAKE_PREFIX_PATH="$prefix" -DLibBGCode_BUILD_TESTS=OFF -DLibBGCode_BUILD_CMD_TOOL=OFF
cmake --build build-libbgcode -j --target install

# Ubuntu's Z3 has no CMake file.
mkdir -p "$prefix/lib/cmake/Z3"
cat > "$prefix/lib/cmake/Z3/Z3Config.cmake" <<'Z3'
if(NOT TARGET z3::libz3)
  find_library(Z3_LIBRARY z3 REQUIRED)
  add_library(z3::libz3 SHARED IMPORTED)
  set_target_properties(z3::libz3 PROPERTIES IMPORTED_LOCATION "${Z3_LIBRARY}")
endif()
Z3
# Its OpenVDB finder looks for the old IlmBase; OpenVDB 10 uses Imath.
python3 - <<'PY'
path = "prusaslicer/cmake/modules/FindOpenVDB.cmake"
text = open(path).read()
if "find_package(IlmBase QUIET)" in text:
    start = text.index("find_package(IlmBase QUIET)")
    end = text.index("find_package(TBB ${_quiet}", start)
    imath = """find_package(Imath CONFIG REQUIRED)
if(NOT TARGET IlmBase::Half)
  add_library(IlmBase::Half INTERFACE IMPORTED)
  set_target_properties(IlmBase::Half PROPERTIES INTERFACE_LINK_LIBRARIES Imath::Imath)
endif()
"""
    open(path, "w").write(text[:start] + imath + text[end:])
PY

mkdir -p prusaslicer/src/tierra
cp "$here/CMakeLists.txt" "$here/slice.cpp" prusaslicer/src/tierra/
grep -q 'add_subdirectory(tierra)' prusaslicer/src/CMakeLists.txt || echo 'add_subdirectory(tierra)' >> prusaslicer/src/CMakeLists.txt

cmake -S prusaslicer -B build -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH="$prefix" -DZ3_DIR="$prefix/lib/cmake/Z3" \
    -DSLIC3R_GUI=0 -DSLIC3R_STATIC=0 -DSLIC3R_PCH=0 -DSLIC3R_ENABLE_FORMAT_STEP=OFF -DSLIC3R_BUILD_TESTS=OFF -DSLIC3R_FHS=1
cmake --build build -j4 --target tierra-slice
python3 "$here/profile.py" prusaslicer/resources/profiles/PrusaResearch.ini mini.ini
find "$work/build" -name tierra-slice -type f
