#include "fieldgate/config.h"

#include <ctype.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

void fg_config_defaults(fg_config *cfg)
{
    cfg->max_speed_kmh = 12.0;
    cfg->max_ramp_kmh_per_s = 2.0;
    cfg->cmd_timeout_ms = 300;
    cfg->tick_ms = 10;
    cfg->reject_limit = 3;
    cfg->heartbeat_timeout_ms = 0;
}

static char *trim(char *text)
{
    char *end;
    while (*text != '\0' && isspace((unsigned char)*text)) {
        text++;
    }
    if (*text == '\0') {
        return text;
    }
    end = text + strlen(text) - 1;
    while (end > text && isspace((unsigned char)*end)) {
        *end = '\0';
        end--;
    }
    return text;
}

static int parse_double(const char *value, double *out)
{
    char *end = NULL;
    double parsed;
    errno = 0;
    parsed = strtod(value, &end);
    if (errno != 0 || end == value) {
        return -1;
    }
    while (*end != '\0' && isspace((unsigned char)*end)) {
        end++;
    }
    if (*end != '\0' || parsed != parsed) {
        return -1;
    }
    *out = parsed;
    return 0;
}

static int parse_int(const char *value, int *out)
{
    char *end = NULL;
    long parsed;
    errno = 0;
    parsed = strtol(value, &end, 10);
    if (errno != 0 || end == value) {
        return -1;
    }
    while (*end != '\0' && isspace((unsigned char)*end)) {
        end++;
    }
    if (*end != '\0' || parsed < 0 || parsed > 1000000) {
        return -1;
    }
    *out = (int)parsed;
    return 0;
}

static int apply_line(char *line, int lineno, fg_config *cfg, char *err, size_t errlen)
{
    char *text = trim(line);
    char *equals;
    char *key;
    char *value;

    if (*text == '\0' || *text == '#') {
        return 0;
    }
    equals = strchr(text, '=');
    if (equals == NULL) {
        snprintf(err, errlen, "line %d: expected key=value", lineno);
        return -1;
    }
    *equals = '\0';
    key = trim(text);
    value = trim(equals + 1);
    if (*key == '\0' || *value == '\0') {
        snprintf(err, errlen, "line %d: empty key or value", lineno);
        return -1;
    }

    if (strcmp(key, "max_speed_kmh") == 0) {
        if (parse_double(value, &cfg->max_speed_kmh) != 0) {
            goto bad_value;
        }
    } else if (strcmp(key, "max_ramp_kmh_per_s") == 0) {
        if (parse_double(value, &cfg->max_ramp_kmh_per_s) != 0) {
            goto bad_value;
        }
    } else if (strcmp(key, "cmd_timeout_ms") == 0) {
        if (parse_int(value, &cfg->cmd_timeout_ms) != 0) {
            goto bad_value;
        }
    } else if (strcmp(key, "tick_ms") == 0) {
        if (parse_int(value, &cfg->tick_ms) != 0) {
            goto bad_value;
        }
    } else if (strcmp(key, "reject_limit") == 0) {
        if (parse_int(value, &cfg->reject_limit) != 0) {
            goto bad_value;
        }
    } else if (strcmp(key, "heartbeat_timeout_ms") == 0) {
        if (parse_int(value, &cfg->heartbeat_timeout_ms) != 0) {
            goto bad_value;
        }
    } else {
        snprintf(err, errlen, "line %d: unknown key '%s'", lineno, key);
        return -1;
    }
    return 0;

bad_value:
    snprintf(err, errlen, "line %d: invalid value for '%s'", lineno, key);
    return -1;
}

static int validate(const fg_config *cfg, char *err, size_t errlen)
{
    if (cfg->max_speed_kmh <= 0.0) {
        snprintf(err, errlen, "max_speed_kmh must be positive");
        return -1;
    }
    if (cfg->max_ramp_kmh_per_s <= 0.0) {
        snprintf(err, errlen, "max_ramp_kmh_per_s must be positive");
        return -1;
    }
    if (cfg->cmd_timeout_ms <= 0) {
        snprintf(err, errlen, "cmd_timeout_ms must be positive");
        return -1;
    }
    if (cfg->tick_ms <= 0 || cfg->tick_ms > 1000) {
        snprintf(err, errlen, "tick_ms must be between 1 and 1000");
        return -1;
    }
    if (cfg->reject_limit < 1) {
        snprintf(err, errlen, "reject_limit must be at least 1");
        return -1;
    }
    if (cfg->heartbeat_timeout_ms < 0) {
        snprintf(err, errlen, "heartbeat_timeout_ms must not be negative");
        return -1;
    }
    return 0;
}

int fg_config_parse(const char *text, fg_config *cfg, char *err, size_t errlen)
{
    char *copy;
    char *save = NULL;
    char *line;
    int lineno = 0;
    int rc = 0;

    fg_config_defaults(cfg);
    copy = strdup(text);
    if (copy == NULL) {
        snprintf(err, errlen, "out of memory");
        return -1;
    }
    for (line = strtok_r(copy, "\n", &save); line != NULL;
         line = strtok_r(NULL, "\n", &save)) {
        lineno++;
        if (apply_line(line, lineno, cfg, err, errlen) != 0) {
            rc = -1;
            break;
        }
    }
    free(copy);
    if (rc != 0) {
        return -1;
    }
    return validate(cfg, err, errlen);
}

int fg_config_load(const char *path, fg_config *cfg, char *err, size_t errlen)
{
    FILE *fp;
    char *line = NULL;
    size_t cap = 0;
    ssize_t len;
    int lineno = 0;

    fg_config_defaults(cfg);
    fp = fopen(path, "r");
    if (fp == NULL) {
        snprintf(err, errlen, "cannot open %s", path);
        return -1;
    }
    while ((len = getline(&line, &cap, fp)) >= 0) {
        (void)len;
        lineno++;
        if (apply_line(line, lineno, cfg, err, errlen) != 0) {
            free(line);
            fclose(fp);
            return -1;
        }
    }
    free(line);
    fclose(fp);
    return validate(cfg, err, errlen);
}
