# FieldGate | Run 1

An operator testing a simulated tractor and third-party baler needs to know who controls speed and why motion stopped. FieldGate gives an independent QNX 8.0 arbiter sole authority over the simulated actuator.

The operator authorizes one implement, acknowledges control and watches a nominal speed profile. If the implement freezes, the arbiter latches a stop. The operator can inspect the reason, verify the event chain and deliberately reset after the fault clears. A test engineer can repeat the scenario with recorded seeds.

**Simulation only.** No real machinery, physical bus or actuator. Describe the scope as “ISO 11783-7 implement-to-tractor speed commands with TIM-style safety behaviour”. No AEF TIM authentication, standards compliance, regulatory assurance or AEF/ISO 25119/AgPL certification claims. Include “Not a safety-certified product” in the README.

Run 1 covers the guest backend and host harness. Dashboard, video, codelab and submission materials belong to Run 2. Protect F3, F5, F6, F7 and the tamper-evident log if time runs short.
