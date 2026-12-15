#include "fieldgate/log.h"

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

static const char *env_or(const char *name, const char *fallback)
{
    const char *value = getenv(name);
    return (value != NULL && value[0] != '\0') ? value : fallback;
}

static void sleep_ms(int milliseconds)
{
    struct timespec ts;
    ts.tv_sec = milliseconds / 1000;
    ts.tv_nsec = (long)(milliseconds % 1000) * 1000000L;
    nanosleep(&ts, NULL);
}

static int print_status(const char *path)
{
    char line[2048];
    FILE *fp = fopen(path, "r");
    if (fp == NULL) {
        fprintf(stderr, "fgctl: status unavailable at %s: %s\n", path, strerror(errno));
        return 1;
    }
    if (fgets(line, sizeof(line), fp) != NULL) {
        fputs(line, stdout);
        if (line[0] != '\0' && line[strlen(line) - 1] != '\n') {
            fputc('\n', stdout);
        }
    }
    fclose(fp);
    return 0;
}

static int send_command(const char *path, const char *command)
{
    int fd = open(path, O_WRONLY | O_NONBLOCK);
    ssize_t wrote;
    if (fd < 0) {
        fprintf(stderr, "fgctl: cannot open %s: %s\n", path, strerror(errno));
        return 1;
    }
    wrote = write(fd, command, strlen(command));
    close(fd);
    if (wrote != (ssize_t)strlen(command)) {
        fprintf(stderr, "fgctl: short write to %s\n", path);
        return 1;
    }
    return 0;
}

static int verify(const char *path)
{
    uint64_t bad = 0;
    char err[256];
    if (fg_log_verify(path, &bad, err, sizeof(err)) == 0) {
        printf("fglog: OK head-chain intact\n");
        return 0;
    }
    printf("fglog: FAIL seq=%llu reason=%s\n", (unsigned long long)bad, err);
    return 1;
}

int main(int argc, char **argv)
{
    const char *ctl = env_or("FG_CTL", "/tmp/fieldgate/ctl");
    const char *status = env_or("FG_STATUS", "/tmp/fieldgate/status.json");
    const char *log = env_or("FG_LOG", "/tmp/fieldgate/log.jsonl");
    const char *command;
    char line[512];

    if (argc < 2) {
        fprintf(stderr,
                "usage: %s status | authorize NAME | reset REASON | disarm | estop\n"
                "          poke-denied WHO | verify [PATH] | probe PATH\n", argv[0]);
        return 2;
    }
    command = argv[1];

    if (strcmp(command, "status") == 0) {
        return print_status(status);
    }
    if (strcmp(command, "verify") == 0) {
        return verify(argc > 2 ? argv[2] : log);
    }
    if (strcmp(command, "probe") == 0) {
        int fd;
        if (argc < 3) {
            fprintf(stderr, "fgctl: probe needs a path\n");
            return 2;
        }
        fd = open(argv[2], O_WRONLY | O_NONBLOCK);
        if (fd < 0) {
            printf("DENIED path=%s errno=%d (%s) speed_unchanged=yes\n",
                   argv[2], errno, strerror(errno));
            return 0;
        }
        close(fd);
        printf("WRITABLE path=%s\n", argv[2]);
        return 1;
    }
    if (strcmp(command, "authorize") == 0 && argc > 2) {
        char *end = NULL;
        unsigned long long name = strtoull(argv[2], &end, 0);
        if (end == argv[2] || *end != '\0') {
            fprintf(stderr, "fgctl: NAME must be a 64-bit hex value\n");
            return 2;
        }
        snprintf(line, sizeof(line), "authorize 0x%016llx\n", name);
    } else if (strcmp(command, "reset") == 0) {
        if (argc < 3 || argv[2][0] == '\0') {
            fprintf(stderr, "fgctl: reset requires a non-empty reason\n");
            return 2;
        }
        snprintf(line, sizeof(line), "reset %s\n", argv[2]);
    } else if (strcmp(command, "disarm") == 0 || strcmp(command, "estop") == 0) {
        snprintf(line, sizeof(line), "%s\n", command);
    } else if (strcmp(command, "poke-denied") == 0) {
        snprintf(line, sizeof(line), "poke-denied %s\n", argc > 2 ? argv[2] : "rogue");
    } else {
        fprintf(stderr, "fgctl: unknown command %s\n", command);
        return 2;
    }

    if (send_command(ctl, line) != 0) {
        return 1;
    }
    sleep_ms(250);
    print_status(status);
    return 0;
}
