#include "fieldgate/tractor.h"

void fg_tractor_init(fg_tractor *tractor, double accel_kmh_per_s)
{
    tractor->speed_kmh = 0.0;
    tractor->accel_kmh_per_s = accel_kmh_per_s;
}

double fg_tractor_step(fg_tractor *tractor, double target_kmh, int tick_ms)
{
    double max_step = tractor->accel_kmh_per_s * (double)tick_ms / 1000.0;
    double delta = target_kmh - tractor->speed_kmh;

    if (delta > max_step) {
        delta = max_step;
    } else if (delta < -max_step) {
        delta = -max_step;
    }
    tractor->speed_kmh += delta;
    if (tractor->speed_kmh < 0.0005 && tractor->speed_kmh > -0.0005) {
        tractor->speed_kmh = 0.0;
    }
    return tractor->speed_kmh;
}
