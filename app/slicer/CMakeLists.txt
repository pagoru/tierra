# Built inside PrusaSlicer's own build: see build.sh.
add_executable(tierra-slice slice.cpp)
target_link_libraries(tierra-slice PRIVATE libslic3r libcereal ${CMAKE_DL_LIBS})
