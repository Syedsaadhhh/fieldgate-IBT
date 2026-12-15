#include "isobus/hardware_integration/can_hardware_interface.hpp"
#include "isobus/hardware_integration/virtual_can_plugin.hpp"
#include "isobus/isobus/can_NAME.hpp"
#include "isobus/isobus/can_network_manager.hpp"
#include "isobus/isobus/isobus_machine_selected_speed_command.hpp"
#include "isobus/isobus/isobus_speed_distance_messages.hpp"

#include "fieldgate/link.h"

#include <atomic>
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdarg>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <memory>
#include <mutex>
#include <string>
#include <thread>

namespace {

std::mutex output_mutex;
bool binary_output = false;
bool verbose = true;
std::atomic<std::uint32_t> receive_sequence{0};
std::atomic<std::uint64_t> command_count{0};
std::atomic<bool> running{true};

std::uint64_t now_ms()
{
    using namespace std::chrono;
    static const steady_clock::time_point start = steady_clock::now();
    return static_cast<std::uint64_t>(
        duration_cast<milliseconds>(steady_clock::now() - start).count());
}

void emit_binary(const fg_link_msg &message)
{
    if (!binary_output) {
        return;
    }
    std::lock_guard<std::mutex> lock(output_mutex);
    if (std::fwrite(&message, sizeof(message), 1, stdout) != 1) {
        running = false;
    }
    std::fflush(stdout);
}

void log_line(const char *format, ...)
{
    if (!verbose) {
        return;
    }
    va_list args;
    va_start(args, format);
    std::lock_guard<std::mutex> lock(output_mutex);
    std::fputs("FGNETD ", stderr);
    std::vfprintf(stderr, format, args);
    std::fputc('\n', stderr);
    std::fflush(stderr);
    va_end(args);
}

isobus::NAME make_name(std::uint32_t identity, isobus::NAME::Function function,
                       std::uint8_t industry_group, std::uint16_t manufacturer)
{
    isobus::NAME name(0);
    name.set_arbitrary_address_capable(true);
    name.set_industry_group(industry_group);
    name.set_device_class(0);
    name.set_function_code(static_cast<std::uint8_t>(function));
    name.set_identity_number(identity);
    name.set_ecu_instance(0);
    name.set_function_instance(0);
    name.set_device_class_instance(0);
    name.set_manufacturer_code(manufacturer);
    return name;
}

double mm_s_to_kmh(std::uint16_t mm_s)
{
    return static_cast<double>(mm_s) / 1000.0 * 3.6;
}

std::uint16_t kmh_to_mm_s(double kmh)
{
    double value = kmh / 3.6 * 1000.0;
    if (value < 0.0) {
        value = 0.0;
    }
    if (value > 65535.0) {
        value = 65535.0;
    }
    return static_cast<std::uint16_t>(value + 0.5);
}

int direction_to_core(isobus::MachineDirection direction)
{
    if (direction == isobus::MachineDirection::Forward) {
        return 1;
    }
    if (direction == isobus::MachineDirection::Reverse) {
        return -1;
    }
    return 0;
}

struct Options {
    std::string fault = "N0";
    int duration_ms = 6000;
    int trigger_ms = 2000;
    bool binary = false;
    bool quiet = false;
};

Options parse_options(int argc, char **argv)
{
    Options options;
    for (int i = 1; i < argc; i++) {
        if (std::strcmp(argv[i], "--fault") == 0 && i + 1 < argc) {
            options.fault = argv[++i];
        } else if (std::strcmp(argv[i], "--duration-ms") == 0 && i + 1 < argc) {
            options.duration_ms = std::atoi(argv[++i]);
        } else if (std::strcmp(argv[i], "--trigger-ms") == 0 && i + 1 < argc) {
            options.trigger_ms = std::atoi(argv[++i]);
        } else if (std::strcmp(argv[i], "--binary") == 0) {
            options.binary = true;
        } else if (std::strcmp(argv[i], "--quiet") == 0) {
            options.quiet = true;
        } else {
            std::fprintf(stderr, "usage: %s [--fault N0|F1|F2|F3|F5|F6|F10|baler] "
                                 "[--duration-ms N] [--trigger-ms N] [--binary] [--quiet]\n",
                         argv[0]);
            std::exit(2);
        }
    }
    return options;
}

void emit_command(const std::shared_ptr<isobus::ControlFunction> &sender,
                  const std::shared_ptr<isobus::MachineSelectedSpeedCommandData> &data)
{
    if (!sender) {
        return;
    }
    fg_link_msg message{};
    message.magic = FG_LINK_MAGIC;
    message.type = FG_MSG_CMD;
    message.name = sender->get_NAME().get_full_name();
    message.sa = sender->get_address();
    message.recv_ms = now_ms();
    message.speed_kmh = mm_s_to_kmh(data->get_machine_speed_setpoint_command());
    message.direction = direction_to_core(data->get_machine_direction_command());
    message.seq = ++receive_sequence;
    message.heartbeat_ok = 1;
    command_count++;
    log_line("CMD name=0x%016llx sa=%u speed_kmh=%.3f dir=%d seq=%u",
             static_cast<unsigned long long>(message.name),
             static_cast<unsigned>(message.sa), message.speed_kmh,
             message.direction, message.seq);
    emit_binary(message);
}

void emit_hello(std::uint64_t name, std::uint8_t address)
{
    fg_link_msg message{};
    message.magic = FG_LINK_MAGIC;
    message.type = FG_MSG_HELLO;
    message.name = name;
    message.sa = address;
    message.recv_ms = now_ms();
    message.heartbeat_ok = 1;
    log_line("HELLO implement_name=0x%016llx sa=%u",
             static_cast<unsigned long long>(name), static_cast<unsigned>(address));
    emit_binary(message);
}

void emit_identity(std::uint64_t old_name, std::uint64_t new_name,
                   std::uint8_t address)
{
    fg_link_msg message{};
    message.magic = FG_LINK_MAGIC;
    message.type = FG_MSG_IDENTITY;
    message.name = new_name;
    message.old_name = old_name;
    message.sa = address;
    message.recv_ms = now_ms();
    message.heartbeat_ok = 1;
    log_line("IDENTITY_CHANGE old_name=0x%016llx new_name=0x%016llx sa=%u",
             static_cast<unsigned long long>(old_name),
             static_cast<unsigned long long>(new_name),
             static_cast<unsigned>(address));
    emit_binary(message);
}

void sleep_ms(int milliseconds)
{
    std::this_thread::sleep_for(std::chrono::milliseconds(milliseconds));
}

double baler_profile(std::uint64_t elapsed)
{
    if (elapsed < 1000) {
        return 0.0;
    }
    if (elapsed < 6000) {
        std::uint64_t step = (elapsed - 1000) / 1000;
        return std::min(10.0, 2.0 * static_cast<double>(step + 1));
    }
    if (elapsed < 12000) {
        return 10.0;
    }
    if (elapsed < 16000) {
        return 6.0;
    }
    if (elapsed < 21000) {
        return 0.0;
    }
    if (elapsed < 26000) {
        std::uint64_t step = (elapsed - 21000) / 1000;
        return std::min(10.0, 2.0 * static_cast<double>(step + 1));
    }
    return 10.0;
}

} // namespace

int main(int argc, char **argv)
{
    const Options options = parse_options(argc, argv);
    binary_output = options.binary;
    verbose = !options.quiet;

    const isobus::NAME tractor_name =
        make_name(1, isobus::NAME::Function::TractorECU, 2, 1407);
    const isobus::NAME implement_name =
        make_name(7, isobus::NAME::Function::RateControl, 2, 1407);

    auto tractor_plugin = std::make_shared<isobus::VirtualCANPlugin>("fieldgate", false);
    auto implement_plugin = std::make_shared<isobus::VirtualCANPlugin>("fieldgate", false);
    if (!isobus::CANHardwareInterface::set_number_of_can_channels(2)) {
        std::fprintf(stderr, "FGNETD FATAL cannot set CAN channels\n");
        return 1;
    }
    if (!isobus::CANHardwareInterface::assign_can_channel_frame_handler(0, tractor_plugin) ||
        !isobus::CANHardwareInterface::assign_can_channel_frame_handler(1, implement_plugin)) {
        std::fprintf(stderr, "FGNETD FATAL cannot assign VirtualCAN\n");
        return 1;
    }
    if (!isobus::CANHardwareInterface::start(true)) {
        std::fprintf(stderr, "FGNETD FATAL cannot start CAN hardware\n");
        return 1;
    }
    sleep_ms(250);

    auto tractor_ecu = isobus::CANNetworkManager::CANNetwork.create_internal_control_function(
        tractor_name, 0);
    auto implement_ecu = isobus::CANNetworkManager::CANNetwork.create_internal_control_function(
        implement_name, 1);

    for (int i = 0; i < 300; i++) {
        if (tractor_ecu->get_address_valid() && implement_ecu->get_address_valid()) {
            break;
        }
        sleep_ms(10);
    }
    if (!implement_ecu->get_address_valid()) {
        std::fprintf(stderr, "FGNETD FATAL implement address claim failed\n");
        isobus::CANHardwareInterface::stop();
        return 1;
    }

    isobus::SpeedMessagesInterface tractor_interface(tractor_ecu, false, false, false, false);
    tractor_interface.initialize();
    isobus::SpeedMessagesInterface implement_interface(implement_ecu, false, false, false, true);
    implement_interface.initialize();

    implement_interface.machineSelectedSpeedCommandTransmitData
        .set_machine_direction_of_travel(isobus::MachineDirection::Forward);
    implement_interface.machineSelectedSpeedCommandTransmitData
        .set_machine_speed_setpoint_command(0);

    tractor_interface.get_machine_selected_speed_command_data_event_publisher()
        .add_listener([](const std::shared_ptr<isobus::MachineSelectedSpeedCommandData> &data, bool) {
            emit_command(data->get_sender_control_function(), data);
        });

    const std::uint64_t implement_full_name = implement_name.get_full_name();
    emit_hello(implement_full_name, implement_ecu->get_address());
    log_line("START fault=%s duration_ms=%d", options.fault.c_str(), options.duration_ms);

    std::shared_ptr<isobus::InternalControlFunction> attacker_ecu;
    std::unique_ptr<isobus::SpeedMessagesInterface> attacker_interface;
    bool attacker_started = false;
    bool stopped_sending = false;
    const std::uint64_t start = now_ms();

    while (running) {
        const std::uint64_t elapsed = now_ms() - start;
        if (elapsed >= static_cast<std::uint64_t>(options.duration_ms)) {
            break;
        }

        double requested_kmh = 0.0;
        const bool after_trigger = elapsed >= static_cast<std::uint64_t>(options.trigger_ms);

        if (options.fault == "N0" || options.fault == "baler") {
            requested_kmh = options.fault == "baler" ? baler_profile(elapsed)
                                                     : std::min(8.0, static_cast<double>(elapsed) / 1000.0 * 2.0);
        } else if (options.fault == "F1") {
            requested_kmh = after_trigger ? 20.0 : 5.0;
        } else if (options.fault == "F2") {
            requested_kmh = 12.0;
        } else if (options.fault == "F3") {
            requested_kmh = 6.0;
        } else if (options.fault == "F5") {
            requested_kmh = 6.0;
        } else if (options.fault == "F6" || options.fault == "F10") {
            requested_kmh = 6.0;
        } else {
            std::fprintf(stderr, "FGNETD FATAL unknown fault %s\n", options.fault.c_str());
            isobus::CANHardwareInterface::stop();
            return 2;
        }

        if (!stopped_sending) {
            implement_interface.machineSelectedSpeedCommandTransmitData
                .set_machine_speed_setpoint_command(kmh_to_mm_s(requested_kmh));
            implement_interface.update();
        }

        if (options.fault == "F3" && after_trigger) {
            stopped_sending = true;
            log_line("SILENT sender stopped at %llu ms",
                     static_cast<unsigned long long>(elapsed));
        }

        if (options.fault == "F5" && after_trigger) {
            log_line("CRASH simulated netd exit at %llu ms",
                     static_cast<unsigned long long>(elapsed));
            std::_Exit(0);
        }

        if ((options.fault == "F6" || options.fault == "F10") && after_trigger &&
            !attacker_started) {
            attacker_started = true;
            const std::uint64_t old_name = implement_name.get_full_name();
            std::uint8_t preferred = implement_ecu->get_address();
            const isobus::NAME attacker_name =
                make_name(2, isobus::NAME::Function::RateControl, 2, 1);
            if (options.fault == "F10") {
                attacker_ecu = isobus::CANNetworkManager::CANNetwork
                                   .create_internal_control_function(attacker_name, 1, preferred);
            } else {
                attacker_ecu = isobus::CANNetworkManager::CANNetwork
                                   .create_internal_control_function(attacker_name, 1);
            }
            if (attacker_ecu) {
                attacker_interface.reset(new isobus::SpeedMessagesInterface(
                    attacker_ecu, false, false, false, true));
                attacker_interface->initialize();
                attacker_interface->machineSelectedSpeedCommandTransmitData
                    .set_machine_direction_of_travel(isobus::MachineDirection::Forward);
                attacker_interface->machineSelectedSpeedCommandTransmitData
                    .set_machine_speed_setpoint_command(kmh_to_mm_s(4.0));
                sleep_ms(100);
                if (options.fault == "F10") {
                    emit_identity(old_name, attacker_name.get_full_name(),
                                  attacker_ecu->get_address_valid()
                                      ? attacker_ecu->get_address()
                                      : preferred);
                }
                log_line("ATTACKER name=0x%016llx sa=%u valid=%d",
                         static_cast<unsigned long long>(attacker_name.get_full_name()),
                         static_cast<unsigned>(attacker_ecu->get_address()),
                         attacker_ecu->get_address_valid() ? 1 : 0);
            }
        }
        if (attacker_interface) {
            attacker_interface->update();
        }

        sleep_ms(10);
    }

    log_line("STOP commands=%llu", static_cast<unsigned long long>(command_count.load()));
    if (binary_output) {
        fg_link_msg message{};
        message.magic = FG_LINK_MAGIC;
        message.type = FG_MSG_STOP;
        message.recv_ms = now_ms();
        emit_binary(message);
    }
    isobus::CANHardwareInterface::stop();
    return 0;
}
