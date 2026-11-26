# Crispus Mundo Tax Agent — Return Prep Workflow Spec v1.1

Source: "Crispus Mundo Tax Agent — Return Prep Workflow Spec v1 (from Nov 26, 2026 returns)" (Google Doc in FIRM INTERNAL).
v1.1 adds the **Return copy rule** (Nov 26, 2026). Everything else in v1 stands.

## Return copy rule (v1.1 — required on every return)

For every return worked, **the file in the folder is the actual SuccessTax return PDF.**

- Name: `UNFINISHED — <Client> <Year> Return (SuccessTax draft).pdf` (final/filed copy: `<Client> <Year> Return (SuccessTax final).pdf`).
- Where: FIRM INTERNAL — Tax Prep Work Files (never shared with clients) until Cyars releases it.
- How: SuccessTax **View/Print** → PDF. The CM panel's **📄 Save return PDF** picks up the View/Print window and files it; or save it as a PDF and use **Upload the return PDF** in the agent app (works on a phone).
- The "UNFINISHED — … Return Draft (figures + review notes)" doc is a **summary and review notes only**. It is never a stand-in for the return and must say so at the top when the PDF is missing.
- A draft is **not finished** until the PDF is saved. If the agent cannot save it (window not reachable, signed out, etc.), it must say so as a blocker right away and put "Save the actual return PDF" first on the Work Tracker — never report the return as saved.

## Workflow (from v1)

1. Load context: client record, Drive client folder, action index, preparer notes, Gmail (IRS letters, transcripts, documents).
2. Open the return: SuccessTax › Clients › search Primary Last Name › open › Edit › Direct Input. Joint returns may be under the spouse.
3. State pop-ups only when residency is clear; otherwise leave blank and flag (no resident return).
4. Roll-forward check on every "(**) Pulled from TY … Not Yet Edited" item: update from current-year third-party data; otherwise keep and flag "not supported by transcript — preparer decides". Never delete.
5. Enter current-year third-party data (1099-DIV; 1099-B summarized by category when basis reported).
6. Red-flag scan written as numbered review items.
7. Never mark Complete; never answer Form 8867; never e-file, sign, pay or delete.
8. Save outputs — **return PDF first (rule above)**, then the summary/review-notes doc (FIRM INTERNAL), client checklist email and any balance notice as unsent Gmail drafts.
9. Log work: memory/CRM, client list status, Work Tracker inbox rows by owner.

## Outputs

| Output | Where | Client sees? |
|---|---|---|
| **Return PDF (SuccessTax View/Print)** | FIRM INTERNAL | Only after Cyars releases it |
| Summary + numbered review flags | FIRM INTERNAL | Never |
| Preparer notes, fee statements | FIRM INTERNAL | Never |
| Client checklist email / balance notice | Gmail drafts, unsent | Only after approval |
| Released documents | Client Drive folder / portal "Shared with client" | Yes, after release |
| Next steps | Work Tracker inbox sheet | No |

Client email standard, fee/collection rules and SuccessTax technical notes: unchanged from v1 (see the Google Doc).

Open items: 1120-S workflow, amendments (1040-X / amended K-1), auto "Shared with client" folder on release.
