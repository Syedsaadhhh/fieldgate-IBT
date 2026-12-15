#ifndef FIELDGATE_LOG_H
#define FIELDGATE_LOG_H

#include <stdint.h>
#include <stdio.h>

#include "fieldgate/state.h"

#define FG_LOG_GENESIS "0000000000000000000000000000000000000000000000000000000000000000"

typedef struct {
    FILE *fp;
    char path[512];
    uint64_t seq;
    char prev_hash[65];
} fg_log;

int fg_log_open(fg_log *log, const char *path, char *err, size_t errlen);
int fg_log_append(fg_log *log, const fg_event_record *ev, char *err, size_t errlen);
void fg_log_close(fg_log *log);

/* Returns 0 when intact. Returns -1 and sets bad_seq to the first broken
 * record (0 when the file cannot be read). */
int fg_log_verify(const char *path, uint64_t *bad_seq, char *err, size_t errlen);

#endif
