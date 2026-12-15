add_executable(fg-netd main.cpp)
target_include_directories(fg-netd PRIVATE
    ${CMAKE_SOURCE_DIR}/core/include
    ${CMAKE_SOURCE_DIR}/third_party/AgIsoStack-plus-plus/utility/include
    ${CMAKE_SOURCE_DIR}/third_party/AgIsoStack-plus-plus/isobus/include
    ${CMAKE_SOURCE_DIR}/third_party/AgIsoStack-plus-plus/hardware_integration/include
)
target_compile_features(fg-netd PRIVATE cxx_std_17)
target_link_libraries(fg-netd PRIVATE isobus::Isobus isobus::HardwareIntegration)
