#include "fieldgate/state.h"

#include <stdio.h>
#include <string.h>

#define FG_EPS 1e-9

static void detail_text(char *dst, size_t len, fg_reason reason, uint64_t name,
                        int has_value, double value, const char *extra)
{
    if (extra != NULL && extra[0] != '\0') {
        snprintf(dst, len, "reason=%s name=0x%016llx detail=%s",
                 fg_reason_name(reason), (unsigned long long)name, extra);
    } else if (has_value) {
        snprintf(dst, len, "reason=%s name=0x%016llx value=%.3f",
                 fg_reason_name(reason), (unsigned long long)name, value);
    } else {
        snprintf(dst, len, "reason=%s name=0x%016llx",
                 fg_reason_name(reason), (unsigned long long)name);
    }
}

static void emit(fg_arbiter *a, uint64_t now_ms, fg_event event,
                 fg_state from, fg_state to, fg_reason reason,
                 uint64_t name, int has_value, double value,
                 const char *extra)
{
    fg_event_record ev;

    if (a->cb == NULL) {
        return;
    }
    memset(&ev, 0, sizeof(ev));
    ev.t_ms = now_ms;
    ev.event = event;
    ev.from = from;
    ev.to = to;
    ev.reason = reason;
    ev.name = name;
    ev.value = value;
    ev.has_value = has_value;
    detail_text(ev.detail, sizeof(ev.detail), reason, name, has_value, value, extra);
    a->cb(a->cb_ctx, &ev);
}

static void ramp_step(fg_arbiter *a, uint64_t now_ms)
{
    double dt;
    double target;
    double max_step;
    double delta;

    if (a->state == FG_STATE_INIT) {
        a->last_ramp_ms = now_ms;
        return;
    }
    if (now_ms <= a->last_ramp_ms) {
        dt = 0.0;
    } else {
        dt = (double)(now_ms - a->last_ramp_ms) / 1000.0;
    }
    if (dt > 0.1) {
        dt = 0.1;
    }
    target = (a->state == FG_STATE_SAFE_STOP) ? 0.0 : a->target_kmh;
    max_step = a->cfg.max_ramp_kmh_per_s * dt;
    delta = target - a->setpoint_kmh;
    if (delta > max_step) {
        delta = max_step;
    } else if (delta < -max_step) {
        delta = -max_step;
    }
    a->setpoint_kmh += delta;
    if (a->setpoint_kmh < 0.0005 && a->setpoint_kmh > -0.0005) {
        a->setpoint_kmh = 0.0;
    }
    a->last_ramp_ms = now_ms;
}

static void enter_safe_stop(fg_arbiter *a, uint64_t now_ms, fg_reason reason,
                            fg_event event, uint64_t name, const char *extra)
{
    fg_state from = a->state;

    a->target_kmh = 0.0;
    a->state = FG_STATE_SAFE_STOP;
    a->safe_stop_reason = reason;
    emit(a, now_ms, event, from, FG_STATE_SAFE_STOP, reason, name, 1,
         a->setpoint_kmh, extra);
}

static int command_valid(const fg_command *cmd)
{
    if (cmd->speed_kmh != cmd->speed_kmh) {
        return 0;
    }
    if (cmd->speed_kmh < 0.0 || cmd->speed_kmh > 1000.0) {
        return 0;
    }
    if (cmd->direction < -1 || cmd->direction > 1) {
        return 0;
    }
    return 1;
}

static fg_decision reject(fg_arbiter *a, uint64_t now_ms, fg_reason reason,
                          const fg_command *cmd)
{
    fg_decision decision;

    a->rejects++;
    emit(a, now_ms, FG_EV_CMD_REJECT, a->state, a->state, reason,
         cmd != NULL ? cmd->name : a->authorized_name, 1,
         cmd != NULL ? cmd->speed_kmh : 0.0, NULL);
    decision.kind = FG_DEC_REJECT;
    decision.reason = reason;
    decision.applied_kmh = a->setpoint_kmh;
    decision.state = a->state;
    decision.transitioned = 0;
    return decision;
}

void fg_arbiter_init(fg_arbiter *a, const fg_config *cfg, uint64_t now_ms)
{
    memset(a, 0, sizeof(*a));
    a->cfg = *cfg;
    a->state = FG_STATE_INIT;
    a->boot_ms = now_ms;
    a->last_cmd_ms = now_ms;
    a->last_ramp_ms = now_ms;
    a->netd_alive = 1;
    a->safe_stop_reason = FG_REASON_NONE;
}

void fg_arbiter_set_event_cb(fg_arbiter *a, fg_event_cb cb, void *ctx)
{
    a->cb = cb;
    a->cb_ctx = ctx;
}

double fg_arbiter_setpoint(const fg_arbiter *a)
{
    return a->setpoint_kmh;
}

int fg_arbiter_tick(fg_arbiter *a, uint64_t now_ms)
{
    if (a->state == FG_STATE_INIT) {
        fg_state from = a->state;
        a->state = FG_STATE_STANDBY;
        a->last_ramp_ms = now_ms;
        emit(a, now_ms, FG_EV_BOOT, from, a->state, FG_REASON_NONE, 0, 0, 0.0, NULL);
        return 0;
    }

    if (a->state == FG_STATE_ACTIVE) {
        if (now_ms > a->last_cmd_ms &&
            now_ms - a->last_cmd_ms > (uint64_t)a->cfg.cmd_timeout_ms) {
            enter_safe_stop(a, now_ms, FG_REASON_TIMEOUT, FG_EV_STALE,
                            a->authorized_name, NULL);
            ramp_step(a, now_ms);
            return 0;
        }
        if (a->cfg.heartbeat_timeout_ms > 0 &&
            now_ms > a->last_cmd_ms &&
            now_ms - a->last_cmd_ms > (uint64_t)a->cfg.heartbeat_timeout_ms) {
            enter_safe_stop(a, now_ms, FG_REASON_HEARTBEAT, FG_EV_SAFE_STOP,
                            a->authorized_name, NULL);
            ramp_step(a, now_ms);
            return 0;
        }
    }

    ramp_step(a, now_ms);
    return 0;
}

fg_decision fg_arbiter_command(fg_arbiter *a, const fg_command *cmd)
{
    fg_decision decision;
    uint64_t now_ms;
    int was_armed;

    memset(&decision, 0, sizeof(decision));
    if (cmd == NULL || !command_valid(cmd)) {
        return reject(a, cmd != NULL ? cmd->recv_ms : 0, FG_REASON_BAD_COMMAND, cmd);
    }
    now_ms = cmd->recv_ms;

    if (a->state == FG_STATE_INIT) {
        return reject(a, now_ms, FG_REASON_NOT_ARMED, cmd);
    }
    if (a->state == FG_STATE_SAFE_STOP) {
        return reject(a, now_ms, a->safe_stop_reason, cmd);
    }
    if (!a->have_authorized) {
        return reject(a, now_ms, FG_REASON_NOT_ARMED, cmd);
    }
    if (cmd->name != a->authorized_name) {
        if (a->state == FG_STATE_ARMED || a->state == FG_STATE_ACTIVE) {
            enter_safe_stop(a, now_ms, FG_REASON_UNAUTHORIZED, FG_EV_UNAUTH_NAME,
                            a->authorized_name, NULL);
            return reject(a, now_ms, FG_REASON_UNAUTHORIZED, cmd);
        }
        return reject(a, now_ms, FG_REASON_UNAUTHORIZED, cmd);
    }
    if (a->have_seq && cmd->seq <= a->last_seq) {
        return reject(a, now_ms, FG_REASON_STALE_SEQ, cmd);
    }
    if (a->cfg.heartbeat_timeout_ms > 0 && !cmd->heartbeat_ok) {
        enter_safe_stop(a, now_ms, FG_REASON_HEARTBEAT, FG_EV_SAFE_STOP,
                        a->authorized_name, NULL);
        return reject(a, now_ms, FG_REASON_HEARTBEAT, cmd);
    }

    /* An authorized, fresh command proves the sender is alive even when its
     * value is rejected. Liveness must not be reported as a timeout. */
    a->last_cmd_ms = now_ms;
    a->implement_sa = cmd->sa;
    a->have_seq = 1;
    a->last_seq = cmd->seq;

    if (cmd->speed_kmh > a->cfg.max_speed_kmh) {
        a->rejects++;
        a->consecutive_overspeed++;
        emit(a, now_ms, FG_EV_CMD_REJECT, a->state, a->state, FG_REASON_OVERSPEED,
             cmd->name, 1, cmd->speed_kmh, NULL);
        if (a->consecutive_overspeed >= a->cfg.reject_limit) {
            enter_safe_stop(a, now_ms, FG_REASON_OVERSPEED, FG_EV_SAFE_STOP,
                            cmd->name, NULL);
        }
        decision.kind = FG_DEC_REJECT;
        decision.reason = FG_REASON_OVERSPEED;
        decision.applied_kmh = a->setpoint_kmh;
        decision.state = a->state;
        decision.transitioned = 0;
        return decision;
    }

    if (a->state == FG_STATE_ACTIVE && cmd->direction != a->direction &&
        a->setpoint_kmh > 0.01) {
        return reject(a, now_ms, FG_REASON_REVERSAL, cmd);
    }

    was_armed = a->state == FG_STATE_ARMED;
    if (was_armed) {
        fg_state from = a->state;
        a->state = FG_STATE_ACTIVE;
        a->last_cmd_ms = now_ms;
        emit(a, now_ms, FG_EV_ACTIVATE, from, a->state, FG_REASON_NONE,
             cmd->name, 0, 0.0, NULL);
    }

    a->consecutive_overspeed = 0;
    a->cmd_kmh = cmd->speed_kmh;
    a->direction = cmd->direction;
    a->target_kmh = (cmd->direction == 0) ? 0.0 : cmd->speed_kmh;

    ramp_step(a, now_ms);
    if (a->target_kmh - a->setpoint_kmh > FG_EPS ||
        a->target_kmh - a->setpoint_kmh < -FG_EPS) {
        a->clamps++;
        emit(a, now_ms, FG_EV_CMD_CLAMP, a->state, a->state, FG_REASON_NONE,
             cmd->name, 1, a->setpoint_kmh, NULL);
        decision.kind = FG_DEC_CLAMP;
        decision.reason = FG_REASON_NONE;
    } else {
        emit(a, now_ms, FG_EV_CMD_ACCEPT, a->state, a->state, FG_REASON_NONE,
             cmd->name, 1, a->setpoint_kmh, NULL);
        decision.kind = FG_DEC_ACCEPT;
        decision.reason = FG_REASON_NONE;
    }
    decision.applied_kmh = a->setpoint_kmh;
    decision.state = a->state;
    decision.transitioned = was_armed ? 1 : 0;
    return decision;
}

int fg_arbiter_authorize(fg_arbiter *a, uint64_t name, uint64_t now_ms)
{
    fg_state from;

    if (a->state != FG_STATE_STANDBY && a->state != FG_STATE_ARMED) {
        emit(a, now_ms, FG_EV_AUTHORIZE, a->state, a->state,
             FG_REASON_INVALID_STATE, name, 0, 0.0, NULL);
        return -2;
    }
    if (name == 0) {
        emit(a, now_ms, FG_EV_AUTHORIZE, a->state, a->state,
             FG_REASON_BAD_COMMAND, name, 0, 0.0, NULL);
        return -3;
    }
    from = a->state;
    a->authorized_name = name;
    a->have_authorized = 1;
    a->state = FG_STATE_ARMED;
    a->target_kmh = 0.0;
    emit(a, now_ms, FG_EV_AUTHORIZE, from, a->state, FG_REASON_NONE, name, 0, 0.0, NULL);
    return 0;
}

int fg_arbiter_reset(fg_arbiter *a, uint64_t now_ms, const char *reason)
{
    fg_state from;

    if (a->state != FG_STATE_SAFE_STOP) {
        emit(a, now_ms, FG_EV_RESET, a->state, a->state, FG_REASON_INVALID_STATE,
             a->authorized_name, 0, 0.0, reason);
        return -2;
    }
    if (a->setpoint_kmh > 0.01 || a->setpoint_kmh < -0.01) {
        emit(a, now_ms, FG_EV_RESET, a->state, a->state, FG_REASON_NOT_STOPPED,
             a->authorized_name, 1, a->setpoint_kmh, reason);
        return -3;
    }
    from = a->state;
    a->state = FG_STATE_STANDBY;
    a->safe_stop_reason = FG_REASON_NONE;
    a->target_kmh = 0.0;
    a->setpoint_kmh = 0.0;
    a->have_authorized = 0;
    a->authorized_name = 0;
    a->implement_sa = 0;
    a->have_seq = 0;
    a->last_seq = 0;
    a->consecutive_overspeed = 0;
    a->direction = 0;
    emit(a, now_ms, FG_EV_RESET, from, a->state, FG_REASON_RESET, 0, 0, 0.0, reason);
    return 0;
}

int fg_arbiter_disarm(fg_arbiter *a, uint64_t now_ms)
{
    fg_state from;

    if (a->state == FG_STATE_INIT || a->state == FG_STATE_SAFE_STOP) {
        emit(a, now_ms, FG_EV_DISARM, a->state, a->state, FG_REASON_INVALID_STATE,
             a->authorized_name, 0, 0.0, NULL);
        return -2;
    }
    from = a->state;
    a->state = FG_STATE_STANDBY;
    a->target_kmh = 0.0;
    a->have_authorized = 0;
    a->authorized_name = 0;
    a->implement_sa = 0;
    a->have_seq = 0;
    a->last_seq = 0;
    a->consecutive_overspeed = 0;
    a->direction = 0;
    emit(a, now_ms, FG_EV_DISARM, from, a->state, FG_REASON_DISARM, 0, 1,
         a->setpoint_kmh, NULL);
    return 0;
}

int fg_arbiter_estop(fg_arbiter *a, uint64_t now_ms)
{
    enter_safe_stop(a, now_ms, FG_REASON_ESTOP, FG_EV_ESTOP, a->authorized_name, NULL);
    return 0;
}

int fg_arbiter_netd_down(fg_arbiter *a, uint64_t now_ms)
{
    fg_state state = a->state;

    a->netd_alive = 0;
    emit(a, now_ms, FG_EV_NETD_DOWN, state, state, FG_REASON_NETD_DOWN,
         a->authorized_name, 0, 0.0, NULL);
    if (state == FG_STATE_ACTIVE || state == FG_STATE_ARMED) {
        enter_safe_stop(a, now_ms, FG_REASON_NETD_DOWN, FG_EV_SAFE_STOP,
                        a->authorized_name, NULL);
    }
    return 0;
}

int fg_arbiter_netd_up(fg_arbiter *a, uint64_t now_ms)
{
    a->netd_alive = 1;
    emit(a, now_ms, FG_EV_NETD_UP, a->state, a->state, FG_REASON_NONE,
         a->authorized_name, 0, 0.0, NULL);
    return 0;
}

int fg_arbiter_identity_change(fg_arbiter *a, uint64_t now_ms,
                               uint64_t new_name, uint8_t sa)
{
    fg_state state = a->state;

    a->implement_sa = sa;
    emit(a, now_ms, FG_EV_IDENTITY_CHANGE, state, state, FG_REASON_IDENTITY,
         new_name, 0, 0.0, NULL);
    if (state == FG_STATE_ACTIVE || state == FG_STATE_ARMED) {
        enter_safe_stop(a, now_ms, FG_REASON_IDENTITY, FG_EV_SAFE_STOP,
                        new_name, NULL);
    }
    return 0;
}

int fg_arbiter_poke_denied(fg_arbiter *a, uint64_t now_ms, const char *who)
{
    emit(a, now_ms, FG_EV_POKE_DENIED, a->state, a->state, FG_REASON_POKE_DENIED,
         a->authorized_name, 0, 0.0, who);
    return 0;
}

int fg_arbiter_status_json(const fg_arbiter *a, uint64_t now_ms,
                           const fg_status_extras *extras,
                           char *buf, size_t len)
{
    uint64_t age = 0;
    int netd_alive = a->netd_alive;
    uint64_t log_seq = 0;
    double tractor_kmh = 0.0;
    char reason[64];
    int n;

    if (now_ms > a->last_cmd_ms) {
        age = now_ms - a->last_cmd_ms;
    }
    if (extras != NULL) {
        tractor_kmh = extras->tractor_kmh;
        netd_alive = extras->netd_alive;
        log_seq = extras->log_seq;
    }
    if (a->state == FG_STATE_SAFE_STOP) {
        snprintf(reason, sizeof(reason), "\"%s\"", fg_reason_name(a->safe_stop_reason));
    } else {
        snprintf(reason, sizeof(reason), "null");
    }

    n = snprintf(buf, len,
                 "{\"v\":1,\"t_ms\":%llu,\"state\":\"%s\","
                 "\"authorized_name\":\"0x%016llx\",\"implement_sa\":%u,"
                 "\"cmd_kmh\":%.3f,\"setpoint_kmh\":%.3f,\"tractor_kmh\":%.3f,"
                 "\"last_cmd_age_ms\":%llu,\"rejects\":%d,\"clamps\":%d,"
                 "\"safe_stop_reason\":%s,\"netd_alive\":%s,\"log_seq\":%llu}",
                 (unsigned long long)now_ms, fg_state_name(a->state),
                 (unsigned long long)a->authorized_name,
                 (unsigned int)a->implement_sa,
                 a->cmd_kmh, a->setpoint_kmh, tractor_kmh,
                 (unsigned long long)age, a->rejects, a->clamps,
                 reason, netd_alive ? "true" : "false",
                 (unsigned long long)log_seq);
    if (n < 0 || (size_t)n >= len) {
        return -1;
    }
    return 0;
}
