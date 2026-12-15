#ifndef FIELDGATE_SHA256_H
#define FIELDGATE_SHA256_H

#include <stddef.h>
#include <stdint.h>

typedef struct {
    uint32_t state[8];
    uint64_t bitlen;
    uint8_t data[64];
    size_t datalen;
} fg_sha256_ctx;

void fg_sha256_init(fg_sha256_ctx *ctx);
void fg_sha256_update(fg_sha256_ctx *ctx, const void *data, size_t len);
void fg_sha256_final(fg_sha256_ctx *ctx, uint8_t out[32]);
void fg_sha256_buf(const void *data, size_t len, uint8_t out[32]);
void fg_sha256_hex(const void *data, size_t len, char out[65]);

/* SHA-256 over the ASCII hex string prev_hex followed by canonical_json. */
void fg_sha256_chain_hex(const char *prev_hex, const char *canonical_json,
                         char out[65]);

#endif
