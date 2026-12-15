#include "fieldgate/log.h"

#include <ctype.h>
#include <errno.h>
#include <stdlib.h>
#include <string.h>

#include "fieldgate/sha256.h"

static void json_escape(const char *src, char *dst, size_t len)
{
    size_t out = 0;
    size_t i;

    for (i = 0; src[i] != '\0' && out + 7 < len; i++) {
        unsigned char c = (unsigned char)src[i];
        if (c == '"' || c == '\\') {
            dst[out++] = '\\';
            dst[out++] = (char)c;
        } else if (c < 0x20) {
            static const char hex[] = "0123456789abcdef";
            dst[out++] = '\\';
            dst[out++] = 'u';
            dst[out++] = '0';
            dst[out++] = '0';
            dst[out++] = hex[(c >> 4) & 0x0f];
            dst[out++] = hex[c & 0x0f];
        } else {
            dst[out++] = (char)c;
        }
    }
    dst[out] = '\0';
}

static int extract_hex64(const char *line, const char *key, char out[65])
{
    const char *start = strstr(line, key);
    int i;

    if (start == NULL) {
        return -1;
    }
    start += strlen(key);
    for (i = 0; i < 64; i++) {
        unsigned char c = (unsigned char)start[i];
        if (!isxdigit(c)) {
            return -1;
        }
        out[i] = (char)tolower(c);
    }
    if (start[64] != '"') {
        return -1;
    }
    out[64] = '\0';
    return 0;
}

static int extract_seq(const char *line, uint64_t *seq)
{
    const char *start = strstr(line, "\"seq\":");
    char *end = NULL;
    unsigned long long value;

    if (start == NULL) {
        return -1;
    }
    start += strlen("\"seq\":");
    errno = 0;
    value = strtoull(start, &end, 10);
    if (errno != 0 || end == start) {
        return -1;
    }
    *seq = (uint64_t)value;
    return 0;
}

int fg_log_open(fg_log *log, const char *path, char *err, size_t errlen)
{
    char *line = NULL;
    size_t cap = 0;
    ssize_t len;
    uint64_t seq;
    char hash[65];

    memset(log, 0, sizeof(*log));
    snprintf(log->path, sizeof(log->path), "%s", path);
    snprintf(log->prev_hash, sizeof(log->prev_hash), "%s", FG_LOG_GENESIS);
    log->fp = fopen(path, "a+");
    if (log->fp == NULL) {
        snprintf(err, errlen, "cannot open %s: %s", path, strerror(errno));
        return -1;
    }
    while ((len = getline(&line, &cap, log->fp)) >= 0) {
        char *text = line;
        while (len > 0 && (line[len - 1] == '\n' || line[len - 1] == '\r')) {
            line[--len] = '\0';
        }
        if (text[0] == '\0') {
            continue;
        }
        if (extract_seq(text, &seq) != 0 ||
            extract_hex64(text, "\"hash\":\"", hash) != 0) {
            free(line);
            fclose(log->fp);
            log->fp = NULL;
            snprintf(err, errlen, "existing log has an unreadable record");
            return -1;
        }
        log->seq = seq;
        snprintf(log->prev_hash, sizeof(log->prev_hash), "%s", hash);
    }
    free(line);
    if (fseek(log->fp, 0, SEEK_END) != 0) {
        fclose(log->fp);
        log->fp = NULL;
        snprintf(err, errlen, "cannot seek %s", path);
        return -1;
    }
    return 0;
}

int fg_log_append(fg_log *log, const fg_event_record *ev, char *err, size_t errlen)
{
    char detail[640];
    char canonical[1024];
    char hash[65];
    char line[1280];
    size_t used;
    int n;

    if (log->fp == NULL) {
        snprintf(err, errlen, "log is not open");
        return -1;
    }
    json_escape(ev->detail, detail, sizeof(detail));
    n = snprintf(canonical, sizeof(canonical),
                 "{\"seq\":%llu,\"t_ms\":%llu,\"event\":\"%s\","
                 "\"state_from\":\"%s\",\"state_to\":\"%s\",\"detail\":\"%s\"}",
                 (unsigned long long)(log->seq + 1),
                 (unsigned long long)ev->t_ms,
                 fg_event_name(ev->event),
                 fg_state_name(ev->from),
                 fg_state_name(ev->to),
                 detail);
    if (n < 0 || (size_t)n >= sizeof(canonical)) {
        snprintf(err, errlen, "event record is too long");
        return -1;
    }
    fg_sha256_chain_hex(log->prev_hash, canonical, hash);
    used = (size_t)n;
    n = snprintf(line, sizeof(line),
                 "%.*s,\"prev_hash\":\"%s\",\"hash\":\"%s\"}",
                 (int)(used - 1), canonical, log->prev_hash, hash);
    if (n < 0 || (size_t)n >= sizeof(line)) {
        snprintf(err, errlen, "log line is too long");
        return -1;
    }
    if (fprintf(log->fp, "%s\n", line) < 0 || fflush(log->fp) != 0) {
        snprintf(err, errlen, "cannot write %s", log->path);
        return -1;
    }
    log->seq++;
    snprintf(log->prev_hash, sizeof(log->prev_hash), "%s", hash);
    return 0;
}

void fg_log_close(fg_log *log)
{
    if (log->fp != NULL) {
        fclose(log->fp);
        log->fp = NULL;
    }
}

int fg_log_verify(const char *path, uint64_t *bad_seq, char *err, size_t errlen)
{
    FILE *fp;
    char *line = NULL;
    size_t cap = 0;
    ssize_t len;
    uint64_t expected = 1;
    char prev[65];
    char canonical[1024];

    if (bad_seq != NULL) {
        *bad_seq = 0;
    }
    fp = fopen(path, "r");
    if (fp == NULL) {
        snprintf(err, errlen, "cannot open %s: %s", path, strerror(errno));
        return -1;
    }
    snprintf(prev, sizeof(prev), "%s", FG_LOG_GENESIS);

    while ((len = getline(&line, &cap, fp)) >= 0) {
        uint64_t seq;
        char recorded_prev[65];
        char recorded_hash[65];
        char computed[65];
        const char *cut;
        size_t prefix;
        size_t i;

        while (len > 0 && (line[len - 1] == '\n' || line[len - 1] == '\r')) {
            line[--len] = '\0';
        }
        if (line[0] == '\0') {
            continue;
        }
        if (extract_seq(line, &seq) != 0) {
            if (bad_seq != NULL) {
                *bad_seq = expected;
            }
            snprintf(err, errlen, "record %llu has no sequence",
                     (unsigned long long)expected);
            free(line);
            fclose(fp);
            return -1;
        }
        if (seq != expected) {
            if (bad_seq != NULL) {
                *bad_seq = seq;
            }
            snprintf(err, errlen, "sequence gap: expected %llu, found %llu",
                     (unsigned long long)expected, (unsigned long long)seq);
            free(line);
            fclose(fp);
            return -1;
        }
        if (extract_hex64(line, "\"prev_hash\":\"", recorded_prev) != 0 ||
            extract_hex64(line, "\"hash\":\"", recorded_hash) != 0) {
            if (bad_seq != NULL) {
                *bad_seq = seq;
            }
            snprintf(err, errlen, "record %llu has an unreadable hash",
                     (unsigned long long)seq);
            free(line);
            fclose(fp);
            return -1;
        }
        if (strcmp(recorded_prev, prev) != 0) {
            if (bad_seq != NULL) {
                *bad_seq = seq;
            }
            snprintf(err, errlen, "record %llu has a broken previous hash",
                     (unsigned long long)seq);
            free(line);
            fclose(fp);
            return -1;
        }
        cut = strstr(line, ",\"prev_hash\":\"");
        if (cut == NULL) {
            if (bad_seq != NULL) {
                *bad_seq = seq;
            }
            snprintf(err, errlen, "record %llu has no hash boundary",
                     (unsigned long long)seq);
            free(line);
            fclose(fp);
            return -1;
        }
        prefix = (size_t)(cut - line);
        if (prefix + 2 > sizeof(canonical)) {
            if (bad_seq != NULL) {
                *bad_seq = seq;
            }
            snprintf(err, errlen, "record %llu is too long",
                     (unsigned long long)seq);
            free(line);
            fclose(fp);
            return -1;
        }
        for (i = 0; i < prefix; i++) {
            canonical[i] = line[i];
        }
        canonical[prefix] = '}';
        canonical[prefix + 1] = '\0';
        fg_sha256_chain_hex(prev, canonical, computed);
        if (strcmp(computed, recorded_hash) != 0) {
            if (bad_seq != NULL) {
                *bad_seq = seq;
            }
            snprintf(err, errlen, "record %llu hash mismatch", (unsigned long long)seq);
            free(line);
            fclose(fp);
            return -1;
        }
        snprintf(prev, sizeof(prev), "%s", recorded_hash);
        expected++;
    }
    free(line);
    fclose(fp);
    return 0;
}
