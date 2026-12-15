#include "fieldgate/log.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(int argc, char **argv)
{
    uint64_t bad = 0;
    char err[256];
    char line[2048];
    char head[65] = FG_LOG_GENESIS;
    unsigned long long records = 0;
    FILE *fp;

    if (argc != 3 || strcmp(argv[1], "verify") != 0) {
        fprintf(stderr, "usage: %s verify PATH\n", argv[0]);
        return 2;
    }
    if (fg_log_verify(argv[2], &bad, err, sizeof(err)) != 0) {
        printf("fglog: FAIL seq=%llu reason=%s\n", (unsigned long long)bad, err);
        return 1;
    }
    fp = fopen(argv[2], "r");
    if (fp == NULL) {
        printf("fglog: FAIL seq=0 reason=cannot reopen verified file\n");
        return 1;
    }
    while (fgets(line, sizeof(line), fp) != NULL) {
        char *hash;
        if (line[0] == '\0' || line[0] == '\n') {
            continue;
        }
        records++;
        hash = strstr(line, "\"hash\":\"");
        if (hash != NULL && strlen(hash + 8) >= 64) {
            memcpy(head, hash + 8, 64);
            head[64] = '\0';
        }
    }
    fclose(fp);
    printf("fglog: OK records=%llu head=%s\n", records, head);
    return 0;
}
