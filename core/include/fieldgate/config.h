#ifndef FIELDGATE_CONFIG_H
#define FIELDGATE_CONFIG_H

#include <stddef.h>

typedef struct {
    double max_speed_kmh;
    double max_ramp_kmh_per_s;
    int cmd_timeout_ms;
    int tick_ms;
    int reject_limit;
    int heartbeat_timeout_ms;
} fg_config;

void fg_config_defaults(fg_config *cfg);

/* Returns 0 on success, -1 on error and fills err. Unknown keys are errors. */
int fg_config_load(const char *path, fg_config *cfg, char *err, size_t errlen);
int fg_config_parse(const char *text, fg_config *cfg, char *err, size_t errlen);

#endif
