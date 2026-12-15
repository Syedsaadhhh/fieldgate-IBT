#ifndef FIELDGATE_TRACTOR_H
#define FIELDGATE_TRACTOR_H

typedef struct {
    double speed_kmh;
    double accel_kmh_per_s;
} fg_tractor;

void fg_tractor_init(fg_tractor *tractor, double accel_kmh_per_s);
double fg_tractor_step(fg_tractor *tractor, double target_kmh, int tick_ms);

#endif
