#ifndef FIELDGATE_LINK_H
#define FIELDGATE_LINK_H

#include <stdint.h>

#define FG_LINK_MAGIC 0x46474C4Bu /* "FGLK" */

typedef enum {
    FG_MSG_CMD = 1,
    FG_MSG_IDENTITY = 2,
    FG_MSG_NETD_DOWN = 3,
    FG_MSG_NETD_UP = 4,
    FG_MSG_HELLO = 5,
    FG_MSG_STOP = 6
} fg_msg_type;

/* Fixed-width, naturally aligned. Used on the Linux pipe and over QNX MsgSend. */
typedef struct {
    uint32_t magic;
    uint32_t type;
    uint64_t name;
    uint64_t old_name;
    uint64_t recv_ms;
    double speed_kmh;
    double value;
    uint32_t sa;
    uint32_t seq;
    int32_t direction;
    int32_t heartbeat_ok;
    uint32_t hb_seq;
    uint32_t reserved;
} fg_link_msg;

#endif
