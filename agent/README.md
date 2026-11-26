# Crispus Mundo Tax Agent

Two modes, picked per return:

- **Enter a signed-off return** (v1.0) — types only preparer-approved lines from a return signed off in Crispus Mundo review.
- **Draft prep** (v1.1, Nov 26, 2026 — from *Return Prep Workflow Spec v1*) — prepares a DRAFT for review passes: opens the client (joint returns may be under the spouse), fills state pop-ups only when residency is clear, roll-forward check on every "(**) Pulled from TY … Not Yet Edited" item (update from current-year data, otherwise keep + flag — never delete), enters current-year third-party lines, writes numbered red flags, and on finish makes the UNFINISHED draft doc (FIRM INTERNAL folder), the client checklist email and any balance notice as unsent Gmail drafts, Work Tracker inbox rows and the client-list status. §7216 consent still required.

In both modes it never e-files, signs, pays, deletes, marks a return Complete or answers Form 8867, and never types credentials, PINs or identity/bank numbers.

| Piece | Where | What it does |
|---|---|---|
| Brain | `server/MundoTaxAgent.gs` + `server/MundoTaxAgentDraft.gs` + `server/MundoTaxAgentHub.gs` (all installed in the **Tax Platform** Apps Script) | Sign-in (Tax Platform email + PIN), client scope, review/consent gate, decides each step with Claude, checks it, logs it |
| Chrome extension | `extension/` | Reads the SuccessTax screen, does the step, repeats. Toolbar button: gold **CM** |
| Phone & computer app | this folder (`/agent/`) on GitHub Pages | Returns ready/not ready, live progress, pause/stop, school district. Install from the browser |

No client data is stored in this repository or on GitHub Pages — everything stays in the Tax Platform (your Google account).

Spec: [SPEC.md](SPEC.md) (v1.1 — the return PDF is the file in the folder).

Tests: `node server/test_server.js` (37 checks) · `node server/test_draft.js` (48, Draft prep) · `node tests/run_extension.js` (15, real Chromium) · `node server/test_hub.js` (23, v1.2 speed/assign/consent/portal status) · `node tests/run_app.js` (5, phone size) · `node tests/run_app_draft.js` (8, Draft prep screens).
