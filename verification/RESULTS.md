# Verification — December 28, 2026
Environment: Node.js v24.24.0, Chromium 131.0.6778.0 via Playwright, localhost, isolated browser contexts, exclusively fictional records.

| Check | Observed result |
|---|---|
| Initial selected routine + restricted pair, no separate grant | Recipient actually saw routine-R only |
| Grant separate permission, create fresh link | Recipient actually saw routine-R and restricted-S |
| Withdraw, then create new link | Earlier restricted link became unavailable in open recipient tab; new recipient view contained routine-R only |
| Wrong passcode | Rejected |
| QR | Canvas rendered; link opened independently (physical scanner not tested) |
| Evidence | Three distinct receiver-observed record sets matched corresponding local disclosure decisions, share IDs and server retrieval events |
| Original reader | Embedded sample flow worked; new local-origin live SMART callback not tested |
| Responsive | 390px viewport had no horizontal document overflow |
| Browser page errors | None |

The final browser harness succeeded; earlier harness attempts required waiting for the newly generated link instead of the previous link and adjusting page readiness. These were harness corrections, not evidence of an external run.

Evidence files: browser-test.json, receiver-evidence.json, synthetic-activity.json, and ten actual screenshots. The QR/passcode screenshot was captured on a disposable local server; the server was stopped and the link is no longer active. The evidence does not establish actual patient permission, external adoption, organizational testing, clinical validity, or compliance.

The repository publishes selected synthetic screenshots; ephemeral QR/passcode and detailed original traces remain in the separately retained source archive. GitHub Pages is a later adaptation, not the environment of this dated run.
