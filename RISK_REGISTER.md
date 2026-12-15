# Risk Register

<!-- Likelihood/Impact: L/M/H. Status: open | mitigated | closed -->
| ID | Risk | Likelihood | Impact | Mitigation | Status |
|---|---|---|---|---|---|
| R1 | Ubuntu lacks a tailnet connection | L | H | Enrollment completed. Verified the host key against the cloud console and connected using batch-mode SSH. | closed |
| R2 | Browser or laptop disconnect during setup | H | H | Use tmux on the station for long jobs. A desktop stop still interrupts the job. Push each verified checkpoint. | open |
| R3 | SDK activation pending despite deployed seat | M | H | Verify the Linux installation and compiler targets on Ubuntu before claiming readiness. | open |
