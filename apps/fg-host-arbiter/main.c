#include "fieldgate/config.h"
#include "fieldgate/link.h"
#include "fieldgate/log.h"
#include "fieldgate/state.h"
#include "fieldgate/tractor.h"

#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

static volatile sig_atomic_t stop_requested = 0;

static void handle_signal(int sig)
{
    (void)sig;
    stop_requested = 1;
}

static uint64_t mono_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000u + (uint64_t)ts.tv_nsec / 1000000u;
}

typedef struct {
    fg_log log;
    int log_open;
    int events;
    int quiet;
    const char *status_path;
    int ctl_fd;
    char ctl_line[256];
    size_t ctl_used;
    fg_tractor tractor;
    int have_tractor;
    uint64_t last_step_ms;
} app_state;

static void write_status_file(const char *path, const char *json)
{
    char tmp[600];
    FILE *fp;

    if (path == NULL) {
        return;
    }
    if (snprintf(tmp, sizeof(tmp), "%s.tmp", path) >= (int)sizeof(tmp)) {
        return;
    }
    fp = fopen(tmp, "w");
    if (fp == NULL) {
        return;
    }
    fprintf(fp, "%s\n", json);
    fclose(fp);
    if (rename(tmp, path) != 0) {
        remove(tmp);
    }
}

static void on_event(void *ctx, const fg_event_record *ev)
{
    app_state *app = (app_state *)ctx;
    char err[256];

    app->events++;
    if (app->log_open) {
        if (fg_log_append(&app->log, ev, err, sizeof(err)) != 0) {
            fprintf(stderr, "FGHOST log append failed: %s\n", err);
        }
    }
    if (!app->quiet) {
        printf("EVENT t_ms=%llu %s %s->%s %s\n",
               (unsigned long long)ev->t_ms, fg_event_name(ev->event),
               fg_state_name(ev->from), fg_state_name(ev->to), ev->detail);
        fflush(stdout);
    }
}

static void print_status(const fg_arbiter *a, uint64_t now_ms,
                         const fg_log *log, const char *prefix,
                         const fg_tractor *tractor, const char *status_path)
{
    fg_status_extras extras;
    char status[1024];

    memset(&extras, 0, sizeof(extras));
    extras.netd_alive = a->netd_alive;
    extras.log_seq = log->seq;
    extras.tractor_kmh = tractor->speed_kmh;
    if (fg_arbiter_status_json(a, now_ms, &extras, status, sizeof(status)) == 0) {
        printf("%s %s\n", prefix, status);
        fflush(stdout);
        write_status_file(status_path, status);
    }
}

static void usage(const char *program)
{
    fprintf(stderr,
            "usage: %s [--log PATH] [--config PATH] [--authorize auto|0xNAME]\n"
            "          [--status-ms N] [--status-file PATH] [--ctl PATH]\n"
            "          [--quiet] [--append]\n",
            program);
}

static void handle_ctl_line(app_state *app, fg_arbiter *arbiter, uint64_t now)
{
    char *line = app->ctl_line;
    char *arg;

    while (*line == ' ') line++;
    if (line[0] == '\0') {
        return;
    }
    arg = strchr(line, ' ');
    if (arg != NULL) {
        *arg++ = '\0';
        while (*arg == ' ') arg++;
    }

    if (strcmp(line, "status") == 0) {
        print_status(arbiter, now, &app->log, "STATUS", &app->tractor, app->status_path);
        printf("CTL OK status\n");
    } else if (strcmp(line, "authorize") == 0 && arg != NULL) {
        char *end = NULL;
        unsigned long long name = strtoull(arg, &end, 0);
        if (end != arg && *end == '\0' &&
            fg_arbiter_authorize(arbiter, (uint64_t)name, now) == 0) {
            printf("CTL OK authorize 0x%016llx\n", name);
        } else {
            printf("CTL ERR authorize\n");
        }
    } else if (strcmp(line, "reset") == 0) {
        if (fg_arbiter_reset(arbiter, now, arg != NULL ? arg : "operator") == 0) {
            printf("CTL OK reset\n");
        } else {
            printf("CTL ERR reset state=%s reason=%s\n",
                   fg_state_name(arbiter->state),
                   fg_reason_name(arbiter->safe_stop_reason));
        }
    } else if (strcmp(line, "disarm") == 0) {
        printf(fg_arbiter_disarm(arbiter, now) == 0 ? "CTL OK disarm\n" : "CTL ERR disarm\n");
    } else if (strcmp(line, "estop") == 0) {
        printf(fg_arbiter_estop(arbiter, now) == 0 ? "CTL OK estop\n" : "CTL ERR estop\n");
    } else if (strcmp(line, "poke-denied") == 0) {
        fg_arbiter_poke_denied(arbiter, now, arg != NULL ? arg : "rogue");
        printf("CTL OK poke-denied\n");
    } else if (strcmp(line, "verify") == 0 && arg != NULL) {
        uint64_t bad = 0;
        char err[256];
        if (fg_log_verify(arg, &bad, err, sizeof(err)) == 0) {
            printf("CTL OK verify records=%llu\n", (unsigned long long)app->log.seq);
        } else {
            printf("CTL ERR verify seq=%llu %s\n", (unsigned long long)bad, err);
        }
    } else {
        printf("CTL ERR unknown\n");
    }
    fflush(stdout);
}

static void read_ctl(app_state *app, fg_arbiter *arbiter, uint64_t now)
{
    char buffer[256];
    ssize_t got;

    if (app->ctl_fd < 0) {
        return;
    }
    got = read(app->ctl_fd, buffer, sizeof(buffer));
    if (got <= 0) {
        return;
    }
    for (ssize_t i = 0; i < got; i++) {
        char ch = buffer[i];
        if (ch == '\n' || ch == '\r') {
            app->ctl_line[app->ctl_used] = '\0';
            handle_ctl_line(app, arbiter, now);
            app->ctl_used = 0;
        } else if (app->ctl_used + 1 < sizeof(app->ctl_line)) {
            app->ctl_line[app->ctl_used++] = ch;
        }
    }
}

int main(int argc, char **argv)
{
    const char *log_path = "/tmp/fieldgate-host/log.jsonl";
    const char *config_path = NULL;
    const char *authorize = "auto";
    const char *status_path = NULL;
    const char *ctl_path = NULL;
    int status_ms = 500;
    int append = 0;
    int quiet = 0;
    fg_config cfg;
    fg_arbiter arbiter;
    app_state app;
    char err[256];
    uint64_t base_fg = 0;
    uint64_t base_wall = 0;
    uint64_t last_status = 0;
    int initialized = 0;
    int authorized = 0;
    int graceful = 0;
    unsigned char buffer[sizeof(fg_link_msg)];
    size_t used = 0;

    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--log") == 0 && i + 1 < argc) {
            log_path = argv[++i];
        } else if (strcmp(argv[i], "--config") == 0 && i + 1 < argc) {
            config_path = argv[++i];
        } else if (strcmp(argv[i], "--authorize") == 0 && i + 1 < argc) {
            authorize = argv[++i];
        } else if (strcmp(argv[i], "--status-ms") == 0 && i + 1 < argc) {
            status_ms = atoi(argv[++i]);
        } else if (strcmp(argv[i], "--status-file") == 0 && i + 1 < argc) {
            status_path = argv[++i];
        } else if (strcmp(argv[i], "--ctl") == 0 && i + 1 < argc) {
            ctl_path = argv[++i];
        } else if (strcmp(argv[i], "--quiet") == 0) {
            quiet = 1;
        } else if (strcmp(argv[i], "--append") == 0) {
            append = 1;
        } else {
            usage(argv[0]);
            return 2;
        }
    }

    if (config_path != NULL) {
        if (fg_config_load(config_path, &cfg, err, sizeof(err)) != 0) {
            fprintf(stderr, "FGHOST config: %s\n", err);
            return 1;
        }
    } else {
        fg_config_defaults(&cfg);
    }

    memset(&app, 0, sizeof(app));
    app.quiet = quiet;
    app.status_path = status_path;
    app.ctl_fd = -1;
    if (!append) {
        remove(log_path);
    }
    if (fg_log_open(&app.log, log_path, err, sizeof(err)) != 0) {
        fprintf(stderr, "FGHOST log: %s\n", err);
        return 1;
    }
    app.log_open = 1;

    if (ctl_path != NULL) {
        remove(ctl_path);
        if (mkfifo(ctl_path, 0600) != 0) {
            fprintf(stderr, "FGHOST ctl: cannot create %s: %s\n", ctl_path, strerror(errno));
            return 1;
        }
        app.ctl_fd = open(ctl_path, O_RDONLY | O_NONBLOCK);
        if (app.ctl_fd < 0) {
            fprintf(stderr, "FGHOST ctl: cannot open %s: %s\n", ctl_path, strerror(errno));
            return 1;
        }
    }

    signal(SIGINT, handle_signal);
    signal(SIGTERM, handle_signal);

    while (!stop_requested) {
        struct pollfd pfds[2];
        nfds_t count = 1;
        int ready;

        pfds[0].fd = STDIN_FILENO;
        pfds[0].events = POLLIN;
        pfds[0].revents = 0;
        if (app.ctl_fd >= 0) {
            pfds[1].fd = app.ctl_fd;
            pfds[1].events = POLLIN;
            pfds[1].revents = 0;
            count = 2;
        }
        ready = poll(pfds, count, 10);

        if (ready > 0 && (pfds[0].revents & (POLLIN | POLLHUP))) {
            ssize_t got = read(STDIN_FILENO, buffer + used, sizeof(buffer) - used);
            if (got <= 0) {
                break;
            }
            used += (size_t)got;
            while (used >= sizeof(fg_link_msg)) {
                fg_link_msg message;
                uint64_t now_fg;

                memcpy(&message, buffer, sizeof(message));
                memmove(buffer, buffer + sizeof(message), used - sizeof(message));
                used -= sizeof(message);
                if (message.magic != FG_LINK_MAGIC) {
                    fprintf(stderr, "FGHOST bad magic\n");
                    continue;
                }
                if (!initialized) {
                    base_fg = message.recv_ms;
                    base_wall = mono_ms();
                    fg_arbiter_init(&arbiter, &cfg, base_fg);
                    fg_arbiter_set_event_cb(&arbiter, on_event, &app);
                    fg_arbiter_tick(&arbiter, base_fg);
                    fg_tractor_init(&app.tractor, cfg.max_ramp_kmh_per_s);
                    app.have_tractor = 1;
                    app.last_step_ms = base_fg;
                    initialized = 1;
                    if (strcmp(authorize, "auto") != 0) {
                        uint64_t name = strtoull(authorize, NULL, 0);
                        if (fg_arbiter_authorize(&arbiter, name, base_fg) == 0) {
                            authorized = 1;
                        }
                    }
                }
                now_fg = message.recv_ms;
                if (now_fg > base_fg + (mono_ms() - base_wall) + 50) {
                    now_fg = base_fg + (mono_ms() - base_wall);
                }
                if (now_fg > app.last_step_ms) {
                    fg_tractor_step(&app.tractor, fg_arbiter_setpoint(&arbiter),
                                    (int)(now_fg - app.last_step_ms));
                    app.last_step_ms = now_fg;
                }
                fg_arbiter_tick(&arbiter, now_fg);

                if (message.type == FG_MSG_HELLO) {
                    printf("HELLO implement_name=0x%016llx sa=%u\n",
                           (unsigned long long)message.name,
                           (unsigned int)message.sa);
                    fflush(stdout);
                    if (!authorized && strcmp(authorize, "auto") == 0) {
                        if (fg_arbiter_authorize(&arbiter, message.name, now_fg) == 0) {
                            authorized = 1;
                        }
                    }
                } else if (message.type == FG_MSG_CMD) {
                    fg_command command;
                    fg_decision decision;
                    memset(&command, 0, sizeof(command));
                    command.name = message.name;
                    command.sa = (uint8_t)message.sa;
                    command.speed_kmh = message.speed_kmh;
                    command.direction = message.direction;
                    command.seq = message.seq;
                    command.recv_ms = message.recv_ms;
                    command.heartbeat_ok = message.heartbeat_ok;
                    command.hb_seq = message.hb_seq;
                    decision = fg_arbiter_command(&arbiter, &command);
                    if (!quiet) {
                        printf("DECISION t_ms=%llu %s reason=%s applied=%.3f state=%s\n",
                               (unsigned long long)now_fg,
                               decision.kind == FG_DEC_ACCEPT ? "ACCEPT" :
                               decision.kind == FG_DEC_CLAMP ? "CLAMP" : "REJECT",
                               fg_reason_name(decision.reason), decision.applied_kmh,
                               fg_state_name(decision.state));
                        fflush(stdout);
                    }
                } else if (message.type == FG_MSG_IDENTITY) {
                    fg_arbiter_identity_change(&arbiter, now_fg, message.name,
                                               (uint8_t)message.sa);
                } else if (message.type == FG_MSG_NETD_DOWN) {
                    fg_arbiter_netd_down(&arbiter, now_fg);
                } else if (message.type == FG_MSG_NETD_UP) {
                    fg_arbiter_netd_up(&arbiter, now_fg);
                } else if (message.type == FG_MSG_STOP) {
                    graceful = 1;
                }
            }
        }

        if (ready > 0 && count == 2 && (pfds[1].revents & POLLIN) && initialized) {
            read_ctl(&app, &arbiter, base_fg + (mono_ms() - base_wall));
        }

        if (initialized) {
            uint64_t now_fg = base_fg + (mono_ms() - base_wall);
            if (now_fg > app.last_step_ms) {
                fg_tractor_step(&app.tractor, fg_arbiter_setpoint(&arbiter),
                                (int)(now_fg - app.last_step_ms));
                app.last_step_ms = now_fg;
            }
            fg_arbiter_tick(&arbiter, now_fg);
            if (status_ms > 0 && now_fg - last_status >= (uint64_t)status_ms) {
                print_status(&arbiter, now_fg, &app.log, "STATUS", &app.tractor, status_path);
                last_status = now_fg;
            }
        }
    }

    if (initialized) {
        uint64_t now_fg = base_fg + (mono_ms() - base_wall);
        fg_arbiter_tick(&arbiter, now_fg);
        fg_tractor_step(&app.tractor, fg_arbiter_setpoint(&arbiter), 0);
        if (!graceful) {
            fg_arbiter_netd_down(&arbiter, now_fg);
        }
        print_status(&arbiter, now_fg, &app.log, "STATUS", &app.tractor, status_path);
        printf("FINAL state=%s reason=%s events=%d log_seq=%llu\n",
               fg_state_name(arbiter.state),
               fg_reason_name(arbiter.safe_stop_reason),
               app.events, (unsigned long long)app.log.seq);
        fflush(stdout);
    } else {
        printf("FINAL state=NO_DATA reason=NONE events=0 log_seq=0\n");
    }

    if (app.log_open) {
        fg_log_close(&app.log);
    }
    if (app.ctl_fd >= 0) {
        close(app.ctl_fd);
    }
    return 0;
}
