#include "fieldgate/state.h"

const char *fg_state_name(fg_state state)
{
    switch (state) {
    case FG_STATE_INIT: return "INIT";
    case FG_STATE_STANDBY: return "STANDBY";
    case FG_STATE_ARMED: return "ARMED";
    case FG_STATE_ACTIVE: return "ACTIVE";
    case FG_STATE_SAFE_STOP: return "SAFE_STOP";
    default: return "UNKNOWN";
    }
}

const char *fg_event_name(fg_event event)
{
    switch (event) {
    case FG_EV_NONE: return "NONE";
    case FG_EV_BOOT: return "BOOT";
    case FG_EV_AUTHORIZE: return "AUTHORIZE";
    case FG_EV_ACTIVATE: return "ACTIVATE";
    case FG_EV_CMD_ACCEPT: return "CMD_ACCEPT";
    case FG_EV_CMD_CLAMP: return "CMD_CLAMP";
    case FG_EV_CMD_REJECT: return "CMD_REJECT";
    case FG_EV_STALE: return "STALE";
    case FG_EV_NETD_DOWN: return "NETD_DOWN";
    case FG_EV_NETD_UP: return "NETD_UP";
    case FG_EV_UNAUTH_NAME: return "UNAUTH_NAME";
    case FG_EV_IDENTITY_CHANGE: return "IDENTITY_CHANGE";
    case FG_EV_SAFE_STOP: return "SAFE_STOP";
    case FG_EV_RESET: return "RESET";
    case FG_EV_DISARM: return "DISARM";
    case FG_EV_ESTOP: return "ESTOP";
    case FG_EV_POKE_DENIED: return "POKE_DENIED";
    case FG_EV_TICK_OVERRUN: return "TICK_OVERRUN";
    default: return "UNKNOWN";
    }
}

const char *fg_reason_name(fg_reason reason)
{
    switch (reason) {
    case FG_REASON_NONE: return "NONE";
    case FG_REASON_NOT_ARMED: return "NOT_ARMED";
    case FG_REASON_OVERSPEED: return "OVERSPEED";
    case FG_REASON_STALE_SEQ: return "STALE_SEQ";
    case FG_REASON_REVERSAL: return "REVERSAL";
    case FG_REASON_UNAUTHORIZED: return "UNAUTHORIZED";
    case FG_REASON_TIMEOUT: return "TIMEOUT";
    case FG_REASON_NETD_DOWN: return "NETD_DOWN";
    case FG_REASON_IDENTITY: return "IDENTITY";
    case FG_REASON_ESTOP: return "ESTOP";
    case FG_REASON_RESET: return "RESET";
    case FG_REASON_DISARM: return "DISARM";
    case FG_REASON_BAD_COMMAND: return "BAD_COMMAND";
    case FG_REASON_NOT_STOPPED: return "NOT_STOPPED";
    case FG_REASON_HEARTBEAT: return "HEARTBEAT";
    case FG_REASON_POKE_DENIED: return "POKE_DENIED";
    case FG_REASON_INVALID_STATE: return "INVALID_STATE";
    default: return "UNKNOWN";
    }
}
