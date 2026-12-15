#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include "fieldgate/config.h"
#include "fieldgate/log.h"
#include "fieldgate/sha256.h"
#include "fieldgate/state.h"
#include "fieldgate/tractor.h"

static int failures;
static int checks;

#define CHECK(cond, msg)                                                      \
    do {                                                                      \
        checks++;                                                             \
        if (!(cond)) {                                                        \
            printf("FAIL %s:%d  %s\n", __FILE__, __LINE__, msg);              \
            failures++;                                                       \
        }                                                                     \
    } while (0)

#define CHECK_NEAR(actual, expected, tol, msg)                                \
    do {                                                                      \
        double a_ = (actual);                                                 \
        double e_ = (expected);                                               \
        checks++;                                                             \
        if (a_ < e_ - (tol) || a_ > e_ + (tol)) {                             \
            printf("FAIL %s:%d  %s (got %.6f, want %.6f)\n",                  \
                   __FILE__, __LINE__, msg, a_, e_);                          \
            failures++;                                                       \
        }                                                                     \
    } while (0)

#define NAME_A 0x83A1B2C3D4E5F601ull
#define NAME_B 0x83A1B2C3D4E5F602ull
#define NAME_ATTACK 0x0102030405060708ull

typedef struct {
    fg_event_record events[512];
    int count;
} collector;

static void collect(void *ctx, const fg_event_record *ev)
{
    collector *c = (collector *)ctx;
    if (c->count < (int)(sizeof(c->events) / sizeof(c->events[0]))) {
        c->events[c->count++] = *ev;
    }
}

static int count_event(const collector *c, fg_event event)
{
    int i;
    int total = 0;
    for (i = 0; i < c->count; i++) {
        if (c->events[i].event == event) {
            total++;
        }
    }
    return total;
}

static fg_config default_config(void)
{
    fg_config cfg;
    fg_config_defaults(&cfg);
    return cfg;
}

static fg_command make_cmd(uint64_t name, double speed, int direction,
                           uint32_t seq, uint64_t t_ms)
{
    fg_command cmd;
    memset(&cmd, 0, sizeof(cmd));
    cmd.name = name;
    cmd.sa = 0x80;
    cmd.speed_kmh = speed;
    cmd.direction = direction;
    cmd.seq = seq;
    cmd.recv_ms = t_ms;
    cmd.heartbeat_ok = 1;
    return cmd;
}

static void activate(fg_arbiter *a, collector *c, uint64_t *t)
{
    fg_command cmd;
    fg_decision dec;

    fg_arbiter_tick(a, *t);
    *t += 10;
    CHECK(fg_arbiter_authorize(a, NAME_A, *t) == 0, "authorize");
    *t += 10;
    cmd = make_cmd(NAME_A, 1.0, 1, 1, *t);
    dec = fg_arbiter_command(a, &cmd);
    CHECK(dec.state == FG_STATE_ACTIVE, "activate state");
    CHECK(dec.transitioned == 1, "activate transition");
    CHECK(count_event(c, FG_EV_ACTIVATE) == 1, "activate event");
    *t += 10;
}

static void test_sha256(void)
{
    char hex[65];

    fg_sha256_hex("", 0, hex);
    CHECK(strcmp(hex, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") == 0,
          "sha256 empty");
    fg_sha256_hex("abc", 3, hex);
    CHECK(strcmp(hex, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") == 0,
          "sha256 abc");
    fg_sha256_hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
                  56, hex);
    CHECK(strcmp(hex, "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1") == 0,
          "sha256 long");
}

static void test_config_parser(void)
{
    fg_config cfg;
    char err[256];

    CHECK(fg_config_parse("max_speed_kmh=9.5\n# comment\n"
                          "max_ramp_kmh_per_s=1.5\ncmd_timeout_ms=250\n"
                          "tick_ms=20\nreject_limit=4\n"
                          "heartbeat_timeout_ms=500\n",
                          &cfg, err, sizeof(err)) == 0, "config parse");
    CHECK_NEAR(cfg.max_speed_kmh, 9.5, 1e-9, "config speed");
    CHECK_NEAR(cfg.max_ramp_kmh_per_s, 1.5, 1e-9, "config ramp");
    CHECK(cfg.cmd_timeout_ms == 250, "config timeout");
    CHECK(cfg.tick_ms == 20, "config tick");
    CHECK(cfg.reject_limit == 4, "config reject limit");
    CHECK(cfg.heartbeat_timeout_ms == 500, "config heartbeat");

    CHECK(fg_config_parse("bogus_key=1\n", &cfg, err, sizeof(err)) == -1,
          "config rejects unknown key");
    CHECK(fg_config_parse("max_speed_kmh=0\n", &cfg, err, sizeof(err)) == -1,
          "config rejects zero speed");
}

static void test_tractor(void)
{
    fg_tractor tractor;
    int i;

    fg_tractor_init(&tractor, 2.0);
    CHECK_NEAR(tractor.speed_kmh, 0.0, 1e-9, "tractor starts stopped");
    for (i = 0; i < 100; i++) {
        fg_tractor_step(&tractor, 12.0, 10);
    }
    CHECK_NEAR(tractor.speed_kmh, 2.0, 1e-6, "tractor ramps at limit");
    for (i = 0; i < 600; i++) {
        fg_tractor_step(&tractor, 0.0, 10);
    }
    CHECK_NEAR(tractor.speed_kmh, 0.0, 1e-6, "tractor ramps to zero");
}

static void test_boot_and_authorize(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    CHECK(a.state == FG_STATE_INIT, "starts in INIT");
    fg_arbiter_tick(&a, 10);
    CHECK(a.state == FG_STATE_STANDBY, "boot to STANDBY");
    CHECK(count_event(&c, FG_EV_BOOT) == 1, "BOOT event");
    CHECK(fg_arbiter_authorize(&a, 0, 20) == -3, "reject zero NAME");
    CHECK(fg_arbiter_authorize(&a, NAME_A, 20) == 0, "authorize NAME");
    CHECK(a.state == FG_STATE_ARMED, "ARMED after authorize");
}

static void test_not_armed(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    fg_command cmd;
    fg_decision dec;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    fg_arbiter_tick(&a, 10);
    cmd = make_cmd(NAME_A, 3.0, 1, 1, 20);
    dec = fg_arbiter_command(&a, &cmd);
    CHECK(dec.kind == FG_DEC_REJECT, "reject before arm");
    CHECK(dec.reason == FG_REASON_NOT_ARMED, "NOT_ARMED reason");
}

static void test_activation_and_ramp(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    fg_command cmd;
    fg_decision dec;
    uint64_t t = 0;
    int i;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    activate(&a, &c, &t);

    cmd = make_cmd(NAME_A, 12.0, 1, 2, t);
    dec = fg_arbiter_command(&a, &cmd);
    CHECK(dec.kind == FG_DEC_CLAMP, "step clamps");
    CHECK_NEAR(dec.applied_kmh, 0.06, 1e-6, "one tick of ramp");
    CHECK(a.clamps >= 1, "clamp counted");
    t += 10;

    for (i = 0; i < 100; i++) {
        cmd.recv_ms = t;
        cmd.seq++;
        dec = fg_arbiter_command(&a, &cmd);
        CHECK(dec.kind == FG_DEC_CLAMP, "sustained ramp clamps");
        fg_arbiter_tick(&a, t);
        t += 10;
    }
    CHECK_NEAR(a.setpoint_kmh, 2.04, 0.05, "ramp reaches 2 km/h after 1 s");
    CHECK(a.state == FG_STATE_ACTIVE, "still ACTIVE");
    CHECK(count_event(&c, FG_EV_SAFE_STOP) == 0, "no false safe stop");
}

static void test_overspeed(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    fg_command cmd;
    fg_decision dec;
    uint64_t t = 0;
    int i;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    activate(&a, &c, &t);

    for (i = 0; i < 3; i++) {
        cmd = make_cmd(NAME_A, 13.0, 1, 2 + (uint32_t)i, t);
        dec = fg_arbiter_command(&a, &cmd);
        CHECK(dec.kind == FG_DEC_REJECT, "over-speed rejects");
        CHECK(dec.reason == FG_REASON_OVERSPEED, "OVERSPEED reason");
        t += 10;
    }
    CHECK(a.state == FG_STATE_SAFE_STOP, "three rejects stop");
    CHECK(a.safe_stop_reason == FG_REASON_OVERSPEED, "over-speed latch");
    CHECK(count_event(&c, FG_EV_SAFE_STOP) == 1, "one SAFE_STOP");
}

static void test_stale(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    uint64_t t = 0;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    activate(&a, &c, &t);
    fg_arbiter_tick(&a, t + 301);
    CHECK(a.state == FG_STATE_SAFE_STOP, "stale enters SAFE_STOP");
    CHECK(a.safe_stop_reason == FG_REASON_TIMEOUT, "stale reason");
    CHECK(count_event(&c, FG_EV_STALE) == 1, "STALE event");
}

static void test_unauthorized(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    fg_command cmd;
    fg_decision dec;
    uint64_t t = 0;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    activate(&a, &c, &t);
    cmd = make_cmd(NAME_B, 1.0, 1, 2, t);
    dec = fg_arbiter_command(&a, &cmd);
    CHECK(dec.kind == FG_DEC_REJECT, "unauthorized rejects");
    CHECK(dec.reason == FG_REASON_UNAUTHORIZED, "UNAUTHORIZED reason");
    CHECK(a.state == FG_STATE_SAFE_STOP, "unauthorized stops");
    CHECK(count_event(&c, FG_EV_UNAUTH_NAME) == 1, "UNAUTH_NAME event");
}

static void test_identity_change(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    uint64_t t = 0;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    activate(&a, &c, &t);
    CHECK(fg_arbiter_identity_change(&a, t, NAME_ATTACK, 0x81) == 0,
          "identity change accepted");
    CHECK(a.state == FG_STATE_SAFE_STOP, "identity change stops");
    CHECK(a.safe_stop_reason == FG_REASON_IDENTITY, "identity reason");
    CHECK(count_event(&c, FG_EV_IDENTITY_CHANGE) == 1, "IDENTITY_CHANGE event");
}

static void test_netd_and_reset(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    uint64_t t = 0;
    int i;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    activate(&a, &c, &t);
    fg_arbiter_netd_down(&a, t);
    CHECK(a.state == FG_STATE_SAFE_STOP, "netd down stops");
    CHECK(a.safe_stop_reason == FG_REASON_NETD_DOWN, "netd reason");
    fg_arbiter_netd_up(&a, t + 10);
    CHECK(a.state == FG_STATE_SAFE_STOP, "netd up stays latched");
    CHECK(fg_arbiter_reset(&a, t + 20, "operator") == -3, "reset blocked while moving");
    for (i = 0; i < 700; i++) {
        fg_arbiter_tick(&a, t + 30 + (uint64_t)i * 10);
    }
    CHECK_NEAR(a.setpoint_kmh, 0.0, 1e-9, "safe stop ramps to zero");
    CHECK(fg_arbiter_reset(&a, t + 8000, "operator") == 0, "reset after stop");
    CHECK(a.state == FG_STATE_STANDBY, "reset to STANDBY");
    CHECK(a.have_authorized == 0, "reset clears authorization");
    CHECK(count_event(&c, FG_EV_RESET) >= 1, "RESET event");
}

static void test_estop_and_disarm(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    uint64_t t = 0;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    fg_arbiter_tick(&a, 10);
    fg_arbiter_estop(&a, 20);
    CHECK(a.state == FG_STATE_SAFE_STOP, "estop from standby");
    CHECK(count_event(&c, FG_EV_ESTOP) == 1, "ESTOP event");

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    activate(&a, &c, &t);
    fg_arbiter_disarm(&a, t);
    CHECK(a.state == FG_STATE_STANDBY, "disarm to STANDBY");
    CHECK(a.have_authorized == 0, "disarm clears authorization");
    fg_arbiter_tick(&a, t + 3000);
    CHECK(a.state == FG_STATE_STANDBY, "disarm stays standby");
}

static void test_reversal(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    fg_command cmd;
    fg_decision dec;
    uint64_t t = 0;
    int i;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    activate(&a, &c, &t);
    cmd = make_cmd(NAME_A, 4.0, 1, 2, t);
    fg_arbiter_command(&a, &cmd);
    for (i = 0; i < 200; i++) {
        cmd.recv_ms = t + (uint64_t)i * 10;
        cmd.seq = 3 + (uint32_t)i;
        fg_arbiter_command(&a, &cmd);
        fg_arbiter_tick(&a, cmd.recv_ms);
    }
    cmd = make_cmd(NAME_A, 4.0, -1, 999, cmd.recv_ms + 10);
    dec = fg_arbiter_command(&a, &cmd);
    CHECK(dec.kind == FG_DEC_REJECT, "reversal rejects");
    CHECK(dec.reason == FG_REASON_REVERSAL, "REVERSAL reason");
}

static void test_status_json(void)
{
    fg_arbiter a;
    collector c;
    fg_config cfg = default_config();
    fg_status_extras extras;
    char buf[1024];
    uint64_t t = 0;

    memset(&c, 0, sizeof(c));
    fg_arbiter_init(&a, &cfg, 0);
    fg_arbiter_set_event_cb(&a, collect, &c);
    activate(&a, &c, &t);
    extras.tractor_kmh = 2.5;
    extras.netd_alive = 1;
    extras.log_seq = 7;
    CHECK(fg_arbiter_status_json(&a, t + 42, &extras, buf, sizeof(buf)) == 0,
          "status json builds");
    CHECK(strstr(buf, "\"v\":1") != NULL, "status version");
    CHECK(strstr(buf, "\"state\":\"ACTIVE\"") != NULL, "status state");
    CHECK(strstr(buf, "\"setpoint_kmh\":") != NULL, "status setpoint");
    CHECK(strstr(buf, "\"tractor_kmh\":2.500") != NULL, "status tractor");
    CHECK(strstr(buf, "\"log_seq\":7") != NULL, "status log seq");
    CHECK(strstr(buf, "\"safe_stop_reason\":null") != NULL, "status null reason");
}

static void test_log(void)
{
    char path[128];
    char tampered[128];
    fg_log log;
    fg_event_record ev;
    char err[256];
    uint64_t bad = 0;
    FILE *src;
    FILE *dst;
    char *line = NULL;
    size_t cap = 0;
    ssize_t len;
    int record = 0;

    snprintf(path, sizeof(path), "/tmp/fieldgate-core-log-%ld.jsonl", (long)getpid());
    snprintf(tampered, sizeof(tampered), "/tmp/fieldgate-core-log-%ld-bad.jsonl",
             (long)getpid());
    remove(path);
    remove(tampered);

    CHECK(fg_log_open(&log, path, err, sizeof(err)) == 0, "log open");
    memset(&ev, 0, sizeof(ev));
    ev.t_ms = 10;
    ev.event = FG_EV_BOOT;
    ev.from = FG_STATE_INIT;
    ev.to = FG_STATE_STANDBY;
    ev.reason = FG_REASON_NONE;
    snprintf(ev.detail, sizeof(ev.detail), "reason=NONE");
    CHECK(fg_log_append(&log, &ev, err, sizeof(err)) == 0, "log append boot");
    ev.t_ms = 20;
    ev.event = FG_EV_AUTHORIZE;
    ev.from = FG_STATE_STANDBY;
    ev.to = FG_STATE_ARMED;
    ev.name = NAME_A;
    snprintf(ev.detail, sizeof(ev.detail), "reason=NONE name=0x%016llx",
             (unsigned long long)NAME_A);
    CHECK(fg_log_append(&log, &ev, err, sizeof(err)) == 0, "log append authorize");
    ev.t_ms = 30;
    ev.event = FG_EV_ACTIVATE;
    ev.from = FG_STATE_ARMED;
    ev.to = FG_STATE_ACTIVE;
    CHECK(fg_log_append(&log, &ev, err, sizeof(err)) == 0, "log append activate");
    fg_log_close(&log);

    CHECK(fg_log_verify(path, &bad, err, sizeof(err)) == 0, "log verifies");
    CHECK(bad == 0, "no bad seq");

    src = fopen(path, "r");
    CHECK(src != NULL, "open log for tamper");
    dst = fopen(tampered, "w");
    CHECK(dst != NULL, "open tampered log");
    if (src != NULL && dst != NULL) {
        while ((len = getline(&line, &cap, src)) >= 0) {
            record++;
            if (record == 2) {
                char *hit = strstr(line, "AUTHORIZE");
                if (hit != NULL) {
                    hit[0] = 'X';
                }
            }
            fputs(line, dst);
        }
    }
    free(line);
    if (src != NULL) {
        fclose(src);
    }
    if (dst != NULL) {
        fclose(dst);
    }
    CHECK(fg_log_verify(tampered, &bad, err, sizeof(err)) == -1, "tamper detected");
    CHECK(bad == 2, "tamper at record 2");
    remove(path);
    remove(tampered);
}

int main(void)
{
    test_sha256();
    test_config_parser();
    test_tractor();
    test_boot_and_authorize();
    test_not_armed();
    test_activation_and_ramp();
    test_overspeed();
    test_stale();
    test_unauthorized();
    test_identity_change();
    test_netd_and_reset();
    test_estop_and_disarm();
    test_reversal();
    test_status_json();
    test_log();

    printf("%d checks, %d failures\n", checks, failures);
    return failures == 0 ? 0 : 1;
}
