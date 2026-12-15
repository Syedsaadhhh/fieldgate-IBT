#ifndef FIELDGATE_STATE_H
#define FIELDGATE_STATE_H

#include <stddef.h>
#include <stdint.h>

#include "fieldgate/config.h"

typedef enum {
    FG_STATE_INIT = 0,
    FG_STATE_STANDBY,
    FG_STATE_ARMED,
    FG_STATE_ACTIVE,
    FG_STATE_SAFE_STOP
} fg_state;

typedef enum {
    FG_EV_NONE = 0,
    FG_EV_BOOT,
    FG_EV_AUTHORIZE,
    FG_EV_ACTIVATE,
    FG_EV_CMD_ACCEPT,
    FG_EV_CMD_CLAMP,
    FG_EV_CMD_REJECT,
    FG_EV_STALE,
    FG_EV_NETD_DOWN,
    FG_EV_NETD_UP,
    FG_EV_UNAUTH_NAME,
    FG_EV_IDENTITY_CHANGE,
    FG_EV_SAFE_STOP,
    FG_EV_RESET,
    FG_EV_DISARM,
    FG_EV_ESTOP,
    FG_EV_POKE_DENIED,
    FG_EV_TICK_OVERRUN
} fg_event;

typedef enum {
    FG_REASON_NONE = 0,
    FG_REASON_NOT_ARMED,
    FG_REASON_OVERSPEED,
    FG_REASON_STALE_SEQ,
    FG_REASON_REVERSAL,
    FG_REASON_UNAUTHORIZED,
    FG_REASON_TIMEOUT,
    FG_REASON_NETD_DOWN,
    FG_REASON_IDENTITY,
    FG_REASON_ESTOP,
    FG_REASON_RESET,
    FG_REASON_DISARM,
    FG_REASON_BAD_COMMAND,
    FG_REASON_NOT_STOPPED,
    FG_REASON_HEARTBEAT,
    FG_REASON_POKE_DENIED,
    FG_REASON_INVALID_STATE
} fg_reason;

typedef enum {
    FG_DEC_ACCEPT = 0,
    FG_DEC_CLAMP,
    FG_DEC_REJECT
} fg_decision_kind;

typedef struct {
    uint64_t name;
    uint8_t sa;
    double speed_kmh;
    int direction;      /* -1 reverse, 0 neutral, 1 forward */
    uint32_t seq;
    uint64_t recv_ms;
    int heartbeat_ok;   /* 1 when valid or heartbeat support is disabled */
    uint32_t hb_seq;
} fg_command;

typedef struct {
    fg_decision_kind kind;
    fg_reason reason;
    double applied_kmh;
    fg_state state;
    int transitioned;
} fg_decision;

typedef struct {
    uint64_t t_ms;
    fg_event event;
    fg_state from;
    fg_state to;
    fg_reason reason;
    uint64_t name;
    double value;
    int has_value;
    char detail[96];
} fg_event_record;

typedef void (*fg_event_cb)(void *ctx, const fg_event_record *ev);

typedef struct {
    double tractor_kmh;
    int netd_alive;
    uint64_t log_seq;
} fg_status_extras;

typedef struct {
    fg_config cfg;
    fg_state state;
    uint64_t authorized_name;
    uint8_t implement_sa;
    int have_authorized;
    uint64_t boot_ms;
    uint64_t last_cmd_ms;
    uint64_t last_ramp_ms;
    uint32_t last_seq;
    int have_seq;
    double target_kmh;
    double setpoint_kmh;
    double cmd_kmh;
    int direction;
    int rejects;
    int clamps;
    int consecutive_overspeed;
    int netd_alive;
    fg_reason safe_stop_reason;
    fg_event_cb cb;
    void *cb_ctx;
} fg_arbiter;

void fg_arbiter_init(fg_arbiter *a, const fg_config *cfg, uint64_t now_ms);
void fg_arbiter_set_event_cb(fg_arbiter *a, fg_event_cb cb, void *ctx);

fg_decision fg_arbiter_command(fg_arbiter *a, const fg_command *cmd);
int fg_arbiter_tick(fg_arbiter *a, uint64_t now_ms);
int fg_arbiter_authorize(fg_arbiter *a, uint64_t name, uint64_t now_ms);
int fg_arbiter_reset(fg_arbiter *a, uint64_t now_ms, const char *reason);
int fg_arbiter_disarm(fg_arbiter *a, uint64_t now_ms);
int fg_arbiter_estop(fg_arbiter *a, uint64_t now_ms);
int fg_arbiter_netd_down(fg_arbiter *a, uint64_t now_ms);
int fg_arbiter_netd_up(fg_arbiter *a, uint64_t now_ms);
int fg_arbiter_identity_change(fg_arbiter *a, uint64_t now_ms, uint64_t new_name, uint8_t sa);
int fg_arbiter_poke_denied(fg_arbiter *a, uint64_t now_ms, const char *who);
double fg_arbiter_setpoint(const fg_arbiter *a);

const char *fg_state_name(fg_state state);
const char *fg_event_name(fg_event event);
const char *fg_reason_name(fg_reason reason);

int fg_arbiter_status_json(const fg_arbiter *a, uint64_t now_ms,
                           const fg_status_extras *extras,
                           char *buf, size_t len);

#endif
