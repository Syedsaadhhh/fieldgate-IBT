import { Info, LockKeyhole, ShieldAlert, ShieldCheck } from "lucide-react";

export function AboutPage() {
  return (
    <main className="page about-page">
      <header className="page-hero">
        <span className="section-label"><Info size={15} /> Architecture & non-claims</span>
        <h1>The tractor decides.</h1>
        <p>
          FieldGate places an independent arbiter between the implement that asks for speed and
          the actuator that applies it. The implement can request. It cannot write the tractor.
        </p>
      </header>

      <section className="architecture-card">
        <div className="arch-head">
          <div>
            <span className="micro">Target design · QNX 8.0</span>
            <h2>One write path, one latch</h2>
          </div>
          <span className="arch-note">Host harness replaces MsgSend with a pipe; the decision path is the same C11 core.</span>
        </div>
        <svg viewBox="0 0 1180 380" className="architecture" role="img" aria-label="Implement or attacker sends ISOBUS speed commands to fg-netd, which forwards to the fg-arbiter over MsgSend. The arbiter alone writes fg-tractor. Status and log pass through /dev/fieldgate and the bridge to the console.">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#6EA8D9" />
            </marker>
          </defs>
          <g className="arch-box">
            <rect x="10" y="30" width="190" height="92" rx="6" />
            <text x="30" y="62" className="arch-label">IMPLEMENT</text>
            <text x="30" y="86" className="arch-title">Baler / retrofit kit</text>
            <text x="30" y="106" className="arch-sub">writes PGN 0xFD43</text>
          </g>
          <g className="arch-box alarm">
            <rect x="10" y="220" width="190" height="92" rx="6" />
            <text x="30" y="252" className="arch-label">ATTACKER</text>
            <text x="30" y="276" className="arch-title">Second ECU</text>
            <text x="30" y="296" className="arch-sub">claims the address</text>
          </g>

          <line x1="200" y1="76" x2="258" y2="150" className="arch-line" markerEnd="url(#arrow)" />
          <line x1="200" y1="266" x2="258" y2="190" className="arch-line" markerEnd="url(#arrow)" />

          <g className="arch-box">
            <rect x="266" y="110" width="206" height="120" rx="6" />
            <text x="286" y="142" className="arch-label">ISOBUS / VIRTUALCAN</text>
            <text x="286" y="168" className="arch-title">fg-netd</text>
            <text x="286" y="190" className="arch-sub">AgIsoStack++ decode</text>
            <text x="286" y="208" className="arch-sub">NAME · SA · speed · seq</text>
          </g>

          <line x1="472" y1="170" x2="536" y2="170" className="arch-line" markerEnd="url(#arrow)" />
          <text x="476" y="158" className="arch-wire">MsgSend</text>

          <g className="arch-box arbiter">
            <rect x="544" y="82" width="246" height="176" rx="6" />
            <text x="564" y="114" className="arch-label">QNX 8.0 · INDEPENDENT</text>
            <text x="564" y="142" className="arch-title">fg-arbiter</text>
            <text x="564" y="166" className="arch-sub">SCHED_FIFO timer · 10 ms</text>
            <text x="564" y="186" className="arch-sub">name + sequence + freshness</text>
            <text x="564" y="206" className="arch-sub">ramp clamp · latched stop</text>
            <text x="564" y="232" className="arch-sub accent">only writer of the setpoint</text>
          </g>

          <line x1="790" y1="170" x2="854" y2="170" className="arch-line" markerEnd="url(#arrow)" />
          <text x="794" y="158" className="arch-wire">uid check</text>

          <g className="arch-box">
            <rect x="862" y="110" width="190" height="120" rx="6" />
            <text x="882" y="142" className="arch-label">ACTUATOR</text>
            <text x="882" y="168" className="arch-title">fg-tractor</text>
            <text x="882" y="190" className="arch-sub">accepts arbiter uid only</text>
            <text x="882" y="208" className="arch-sub">simulated setpoint</text>
          </g>

          <path d="M690 258 V322 H1100 V286" className="arch-line dashed" markerEnd="url(#arrow)" />
          <text x="720" y="314" className="arch-wire">/dev/fieldgate · log JSONL</text>

          <g className="arch-box">
            <rect x="930" y="286" width="170" height="70" rx="6" />
            <text x="948" y="312" className="arch-label">BRIDGE</text>
            <text x="948" y="336" className="arch-title">127.0.0.1:8787</text>
          </g>

          <g className="arch-box">
            <rect x="690" y="286" width="190" height="70" rx="6" />
            <text x="708" y="312" className="arch-label">OPERATOR</text>
            <text x="708" y="336" className="arch-title">console</text>
          </g>
          <line x1="930" y1="321" x2="888" y2="321" className="arch-line" markerEnd="url(#arrow)" />
        </svg>
      </section>

      <section className="about-grid">
        <article className="proof-card">
          <span className="section-label"><LockKeyhole size={15} /> The rule</span>
          <h2>Authority is explicit.</h2>
          <p>
            The arbiter starts in STANDBY. It accepts one 64-bit NAME only after the operator
            authorizes it. Every command is checked for identity, sequence, freshness, direction and
            the speed envelope before it can move the setpoint.
          </p>
        </article>
        <article className="proof-card">
          <span className="section-label"><ShieldAlert size={15} /> The latch</span>
          <h2>Stops stay stopped.</h2>
          <p>
            Overspeed, silence, network loss, an unauthorized NAME or an address identity change
            latches SAFE STOP. The setpoint ramps to zero. Only a reset with a recorded reason, at
            zero, returns to STANDBY — and the operator must authorize again.
          </p>
        </article>
        <article className="proof-card">
          <span className="section-label"><ShieldCheck size={15} /> The proof</span>
          <h2>One edited byte shows.</h2>
          <p>
            Each event is hashed with the previous hash over a canonical JSON record. The browser
            verifies the exact exported bytes with Web Crypto. Editing one field breaks the chain at
            that sequence and every later link.
          </p>
        </article>
      </section>

      <section className="nonclaims">
        <h2>Non-claims</h2>
        <ul>
          <li>Simulation only. Not a safety-certified product. Not AEF TIM certified.</li>
          <li>No physical tractor, CAN controller or ISOBUS segment was actuated.</li>
          <li>VirtualCAN is an in-process simulation; it does not exercise QNX io-sock or a physical CAN controller.</li>
          <li>The campaign numbers are FieldGate's own behaviour on the QNX guest. They are not a physical-CAN measurement or an OS comparison.</li>
          <li>QNX is verified only to the extent shown on the evidence page: guest processes, the campaign rows marked verified, and the rows still marked not run.</li>
          <li>No AI features and no generated data in the shipped console. Recordings come from the harness run that produced them.</li>
        </ul>
      </section>
    </main>
  );
}
