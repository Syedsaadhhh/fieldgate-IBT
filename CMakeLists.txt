cmake_minimum_required(VERSION 3.16)
project(fieldgate LANGUAGES C CXX)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

set(BUILD_TESTING OFF CACHE BOOL "" FORCE)
set(BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(BUILD_COVERAGE OFF CACHE BOOL "" FORCE)
set(CAN_DRIVER "VirtualCAN" CACHE STRING "" FORCE)

add_library(fieldgate_core STATIC
    core/src/config.c
    core/src/arbiter.c
    core/src/names.c
    core/src/sha256.c
    core/src/log.c
    core/src/tractor.c
)
target_include_directories(fieldgate_core PUBLIC core/include)
target_compile_definitions(fieldgate_core PUBLIC _POSIX_C_SOURCE=200809L)
target_compile_options(fieldgate_core PRIVATE -Wall -Wextra -Werror)

add_subdirectory(third_party/AgIsoStack-plus-plus EXCLUDE_FROM_ALL)
add_subdirectory(apps/fg-netd)
add_subdirectory(apps/fg-host-arbiter)
add_subdirectory(apps/fglog)
add_subdirectory(apps/fgctl)
