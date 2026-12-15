add_executable(fglog main.c)
target_compile_definitions(fglog PRIVATE _POSIX_C_SOURCE=200809L)
target_include_directories(fglog PRIVATE ${CMAKE_SOURCE_DIR}/core/include)
target_link_libraries(fglog PRIVATE fieldgate_core)
