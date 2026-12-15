add_executable(fg-host-arbiter main.c)
target_compile_definitions(fg-host-arbiter PRIVATE _POSIX_C_SOURCE=200809L)
target_include_directories(fg-host-arbiter PRIVATE ${CMAKE_SOURCE_DIR}/core/include)
target_link_libraries(fg-host-arbiter PRIVATE fieldgate_core)
