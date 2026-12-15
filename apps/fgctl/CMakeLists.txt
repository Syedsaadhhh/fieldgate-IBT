add_executable(fgctl main.c)
target_compile_definitions(fgctl PRIVATE _POSIX_C_SOURCE=200809L)
target_include_directories(fgctl PRIVATE ${CMAKE_SOURCE_DIR}/core/include)
target_link_libraries(fgctl PRIVATE fieldgate_core)
