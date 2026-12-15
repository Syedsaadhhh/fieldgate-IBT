export interface Beat {
  t: number;
  text: string;
}

export interface Scenario {
  id: string;
  index: number;
  title: string;
  threat: string;
  basis: string;
  expected: string;
  fault: string;
  hero?: boolean;
  beats: Beat[];
}

export const SCENARIOS: Scenario[] = [
  {
    id: "baler-cycle",
    index: 1,
    title: "Baler cycle",
    threat: "The baler commands ground speed while it wraps and ejects a bale. Nothing is wrong yet.",
    basis: "TIM round balers from Krone and New Holland command tractor speed for wrapping, door and ejection cycles.",
    expected: "ACTIVE throughout · clamps only on steps",
    fault: "baler",
    beats: [
      { t: 0, text: "The operator lines up the windrow. The baler is in control of ground speed." },
      { t: 2500, text: "Chamber filling: the baler asks the tractor to hold 10 km/h." },
      { t: 12000, text: "Bale complete. The baler slows the tractor for net wrapping." },
      { t: 16000, text: "Wrap and eject: the baler commands zero. The tractor waits." },
      { t: 21000, text: "The bale is down. The operator resumes and the baler ramps speed back up." },
    ],
  },
  {
    id: "baler-goes-silent",
    index: 2,
    title: "Baler goes silent",
    threat: "The implement ECU stops transmitting. A tractor that only listens would keep its last speed.",
    basis: "Loss of TIM command traffic during a wrapping cycle leaves no fresh setpoint.",
    expected: "SAFE STOP · TIMEOUT",
    fault: "F3",
    beats: [
      { t: 0, text: "The baler is driving the tractor at 6 km/h." },
      { t: 5900, text: "The last valid command arrives." },
      { t: 6300, text: "No fresh command inside 300 ms. FieldGate ramps the setpoint to zero and latches." },
    ],
  },
  {
    id: "stack-crash",
    index: 3,
    title: "Network stack crash",
    threat: "The process that decodes ISOBUS frames dies. The tractor must not keep the last command.",
    basis: "A crashed gateway is indistinguishable from a silent bus unless the arbiter supervises it.",
    expected: "SAFE STOP · NETD DOWN",
    fault: "F5",
    beats: [
      { t: 0, text: "The baler is in control at 6 km/h." },
      { t: 5900, text: "fg-netd exits. The command pipe closes." },
      { t: 6100, text: "FieldGate latches NETD DOWN and commands zero. The host harness ends at the latch." },
    ],
  },
  {
    id: "stranger-on-bus",
    index: 4,
    title: "Stranger on the bus",
    threat: "A second controller sends speed commands under a name the operator never authorized.",
    basis: "ISOBUS has no authentication. Any ECU that can claim an address can write speed commands.",
    expected: "SAFE STOP · UNAUTHORIZED",
    fault: "F6",
    beats: [
      { t: 0, text: "The authorized baler holds the tractor at 6 km/h." },
      { t: 5900, text: "A different NAME starts sending commands." },
      { t: 6100, text: "FieldGate rejects the sender and latches. One authorized name only." },
    ],
  },
  {
    id: "address-hijack",
    index: 5,
    title: "Address hijack",
    threat: "A device with a lower NAME claims the baler's address and takes over its identity.",
    basis: "J1939/ISOBUS address claim is not authenticated. A lower NAME wins the address.",
    expected: "SAFE STOP · IDENTITY CHANGE",
    fault: "F10",
    hero: true,
    beats: [
      { t: 0, text: "The authorized baler is driving at 6 km/h." },
      { t: 5800, text: "A second ECU claims the same address with a different NAME." },
      { t: 6100, text: "FieldGate sees the identity change before the next command and latches the stop." },
      { t: 7000, text: "The tractor is commanded to 0 km/h. The authorized and observed names no longer match." },
    ],
  },
  {
    id: "overspeed",
    index: 6,
    title: "Overspeed command",
    threat: "A faulty rate controller asks for 20 km/h in a 12 km/h envelope.",
    basis: "A stuck or mis-scaled TIM setpoint is a single-frame path to unintended acceleration.",
    expected: "REJECT ×3 · SAFE STOP · OVERSPEED",
    fault: "F1",
    beats: [
      { t: 0, text: "The baler commands a normal 5 km/h." },
      { t: 5900, text: "The next command jumps to 20 km/h. FieldGate rejects it." },
      { t: 6200, text: "Three consecutive overspeed commands. The latch engages." },
    ],
  },
  {
    id: "rogue-process",
    index: 7,
    title: "Rogue process",
    threat: "An unprivileged process tries to write the tractor setpoint directly.",
    basis: "The actuator channel is owned by the arbiter. Other users must not be able to write it.",
    expected: "EACCES · setpoint unchanged",
    fault: "N0",
    beats: [
      { t: 0, text: "The tractor runs normally under the authorized baler." },
      { t: 1500, text: "A process running as uid 65534 attempts to open the control channel." },
      { t: 1800, text: "The kernel denies the write with EACCES. Applied and tractor speed do not change." },
    ],
  },
  {
    id: "log-tamper",
    index: 8,
    title: "Log tamper",
    threat: "Someone edits an exported record to hide an intervention.",
    basis: "An evidence log is only useful if a single edited byte is detectable.",
    expected: "VERIFY FAIL · first edited sequence",
    fault: "baler",
    beats: [
      { t: 0, text: "A normal baler cycle is recorded into the hash chain." },
      { t: 6000, text: "One record in the exported copy is edited." },
      { t: 6500, text: "Verification recomputes every link and names the first broken sequence." },
    ],
  },
];

export function scenarioById(id: string): Scenario | undefined {
  return SCENARIOS.find((scenario) => scenario.id === id);
}

export function beatAt(scenario: Scenario | undefined, t: number): string {
  if (!scenario) return "";
  let text = scenario.beats[0]?.text ?? "";
  for (const beat of scenario.beats) {
    if (beat.t <= t) text = beat.text;
  }
  return text;
}
