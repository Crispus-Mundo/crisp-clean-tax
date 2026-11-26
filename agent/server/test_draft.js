// Draft prep (Spec v1, Nov 26 2026) tests — MundoTaxAgent.gs + MundoTaxAgentDraft.gs on the stand-in Tax Platform.
// Run: node agent/server/test_draft.js
const {world} = require('./harness');
const pass = [], fail = [];
const check = (n, c, x) => (c ? pass : fail).push(n + (c ? '' : '  >> ' + JSON.stringify(x).slice(0, 400)));
const T = 'TOK-EMP';
const P = extra => ({url: 'https://www.mytaxoffice.com/main/pro/olt.php', title: 'SuccessTax',
  text: 'Forms\n1099R (**) Pulled from TY 2024 Not Yet Edited\nW2 #1\nEarned Income Credit worksheet\nTotal Income 52,341.12\nAdjusted Gross Income 52,341.12\nPayments 6,100.00\nRefund 1,234.00',
  elements: [
    {ref: '0:1', tag: 'input', type: 'text', name: 'wages_tips', label: 'Wages, tips', value: ''},
    {ref: '0:2', tag: 'button', type: 'button', id: 'SaveSubmitButton', label: 'Save'},
    {ref: '0:3', tag: 'button', type: 'button', label: 'Complete'},
    {ref: '0:4', tag: 'a', label: 'Form 8867 Paid Preparer Due Diligence', href: '#'},
    {ref: '0:5', tag: 'input', type: 'checkbox', name: 'f8867_q1', label: 'Did you interview the taxpayer?'},
    {ref: '0:6', tag: 'a', label: 'Back', href: 'javascript:history.back()'},
    {ref: '0:7', tag: 'select', name: 'cboSoldmonthB', label: 'Month sold', options: [{value: '11', text: 'Nov'}, {value: '12', text: 'Dec'}]},
    {ref: '0:8', tag: 'input', type: 'text', name: 'txtSearchLast', label: 'Primary Last Name', value: ''},
    {ref: '0:9', tag: 'select', name: 'status', label: 'Return status', options: [{value: 'C', text: 'Complete'}, {value: 'I', text: 'Incomplete'}]},
    {ref: '0:10', tag: 'button', type: 'button', id: 'SaveSubmitButtonIgnore', label: 'Save & ignore non-critical errors'},
    ...(extra || [])]});

// a draft can be prepared on a return that is NOT signed off (R2), but needs §7216 consent
let w = world();
w.tables.ENTRIES.push(
  {returnId: 'R2', form: '1040', line: '1a', lineLabel: 'Wages', sourceField: 'W-2 box 1', sourceValue: '52341.12', proposedValue: 52341.12, sourceDocumentId: 'DOCW2', preparerStatus: 'PROPOSED'},
  {returnId: 'R2', form: '8949', line: 'A', lineLabel: 'Proceeds', sourceField: '1099-B box 1d', sourceValue: '12000', proposedValue: 12000, sourceDocumentId: 'DOCB', preparerStatus: 'PROPOSED', payerName: 'Schwab'},
  {returnId: 'R2', form: '8949', line: 'A', lineLabel: 'Date sold', sourceField: '1099-B box 1c', sourceValue: '12/15/2025', proposedValue: '12/15/2025', sourceDocumentId: 'DOCB', preparerStatus: 'PROPOSED'},
  {returnId: 'R2', form: 'SchC', line: '9', lineLabel: 'Car and truck expenses', sourceField: 'Schedule C line 9', sourceValue: '4999', proposedValue: 4999, sourceDocumentId: 'DOCC', preparerStatus: 'PROPOSED'},
  {returnId: 'R2', form: '1040', line: '2b', lineLabel: 'Rejected line', sourceField: '1099-INT box 1', sourceValue: '888', sourceDocumentId: 'DOCI', preparerStatus: 'REJECTED'});
w.tables.CLIENTS.find(c => c.id === 'C2').email = 'pat@example.com';
w.tables.CLIENTS.find(c => c.id === 'C2').spouseName = 'Mona Example';
let rs = w.call({action: 'returns', token: T}).returns;
check('default mode is Enter (unchanged behavior)', rs.find(r => r.returnId === 'R2').mode === 'ENTER' && !rs.find(r => r.returnId === 'R2').ready, rs);
check('set Draft mode', w.call({action: 'mode', token: T, returnId: 'R2', mode: 'DRAFT', residency: 'clear'}).mode === 'DRAFT');
rs = w.call({action: 'returns', token: T}).returns;
check('Draft mode: unsigned return is ready (draft only)', rs.find(r => r.returnId === 'R2').ready, rs);
const ld = w.call({action: 'load', token: T, returnId: 'R2'});
check('Draft load lists proposed lines, not rejected ones', ld.mode === 'DRAFT' && JSON.stringify(ld).includes('52341.12') && !JSON.stringify(ld).includes('888'), ld);
check('mode out of scope refused', /not assigned/.test(w.call({action: 'mode', token: T, returnId: 'R3', mode: 'DRAFT'}).error));
check('intern cannot start draft', /Interns/.test(w.call({action: 'start', token: 'TOK-INT', returnId: 'R1', mode: 'DRAFT'}).error));
// consent gate still applies
const w0 = world(); w0.tables.RETURNS.find(r => r.id === 'R2').consentStatus = 'NONE';
w0.call({action: 'mode', token: T, returnId: 'R2', mode: 'DRAFT'});
check('no §7216 consent -> draft blocked', /7216/.test(w0.call({action: 'start', token: T, returnId: 'R2'}).error || ''));

// context (step 1)
const cx = w.call({action: 'context', token: T, returnId: 'R2'});
check('context: Drive client folder + Gmail subjects', cx.ok && cx.drive.length === 1 && cx.gmail[0].subject.includes('CP2000') && cx.spouse === 'Mona Example', cx);

// the draft run — old extension compatibility: start with no mode uses the saved mode
w.g.agentClaude_ = (() => { const q = [
  {action: 'type', ref: '0:8', value: 'Example'},                          // search by last name
  {action: 'type', ref: '0:1', value: '52341.12'},                         // current-year figure (proposed line)
  {action: 'type', ref: '0:1', value: '99999'},                            // invented — refused
  {action: 'type', ref: '0:1', value: '888'},                              // rejected line — refused
  {action: 'click', ref: '0:3'},                                           // Complete — refused
  {action: 'click', ref: '0:4'},                                           // 8867 — refused
  {action: 'check', ref: '0:5'},                                           // 8867 question — refused
  {action: 'click', ref: '0:6'},                                           // browser back — refused
  {action: 'select', ref: '0:7', value: '12'},                             // sale month from 12/15/2025
  {action: 'select', ref: '0:9', value: 'C'},                              // status Complete — refused
  {action: 'click', ref: '0:10'},                                          // save ignoring non-critical — allowed
  {action: 'flag', category: 'ROLLFORWARD', message: '1099-R $54,427 carried from 2024 — not supported by transcript — preparer decides'},
  {action: 'flag', category: 'CLIENT', message: 'Confirm whether the 1099-R account was closed in 2025.'},
  {action: 'flag', category: 'NONSENSE', message: 'odd'},                  // unknown category -> REVIEW
  {action: 'mark_done', doc: 'W-2 · DOCW2'},
  {action: 'finished', message: 'Draft ready; return left Incomplete.'}]; return () => JSON.stringify(q.shift() || {action: 'wait'}); })();
const st = w.call({action: 'start', token: T, returnId: 'R2'});
check('start without mode uses saved Draft mode (old extension works)', st.mode === 'DRAFT', st);
const step = () => w.call({action: 'step', token: T, runId: st.runId, observation: P(), lastResult: ''});
const o = Array.from({length: 16}, step);
check('types client last name in search', o[0].action === 'type' && o[0].value === 'Example', o[0]);
check('types current-year figure', o[1].action === 'type' && o[1].value === '52341.12', o[1]);
check('invented number refused', o[2].action === 'refused', o[2]);
check('rejected line value refused', o[3].action === 'refused', o[3]);
check('"Complete" button refused', o[4].action === 'refused' && /Incomplete/.test(o[4].reason), o[4]);
check('Form 8867 link refused', o[5].action === 'refused' && /8867/.test(o[5].reason), o[5]);
check('8867 question refused', o[6].action === 'refused', o[6]);
check('browser Back refused', o[7].action === 'refused', o[7]);
check('1099-B sale month from date allowed', o[8].action === 'select' && o[8].value === '12', o[8]);
check('status "Complete" choice refused', o[9].action === 'refused', o[9]);
check('SaveSubmitButtonIgnore allowed', o[10].action === 'click', o[10]);
check('flag recorded', o[11].action === 'flag' && /ROLLFORWARD/.test(o[11].did), o[11]);
check('unknown flag category -> REVIEW', o[13].category === 'REVIEW', o[13]);
check('finished -> DRAFT_READY with outputs', o[15].status === 'DRAFT_READY' && o[15].outputs && o[15].outputs.draftDoc, o[15]);
const run = w.call({action: 'run', token: T, runId: st.runId}).run;
check('roll-forward item captured from page', run.rollForward.some(r => /Pulled from TY 2024/.test(r)), run.rollForward);
check('refund meter totals captured', run.totals['Total Income'] === '52,341.12' && run.totals.Payments === '6,100.00', run.totals);
// outputs
const doc = w.made.docs[0], dtext = doc ? doc.text.join('\n') : '';
check('draft doc title per spec', doc && doc.title === 'UNFINISHED — Pat Example 2025 Return Draft (figures + review notes)', doc && doc.title);
check('draft doc moved to FIRM INTERNAL', w.made.moved.includes(doc.id));
check('draft doc: numbered flags incl. AI + scan (EIC/8867, vehicle, x,x99, roll-forward)',
  /1099-R \$54,427/.test(dtext) && /8867/.test(dtext) && /mileage log/.test(dtext) && /x,x99/.test(dtext) && /Carried over from prior year/.test(dtext), dtext.slice(0, 3000));
check('draft doc says left Incomplete, not e-filed', /left INCOMPLETE/.test(dtext));
check('draft doc lists figures typed', /52341\.12/.test(dtext));
const mail = w.made.drafts[0];
check('checklist email is a Gmail DRAFT to the client', mail && mail.to === 'pat@example.com' && /what I need/i.test(mail.subj), mail);
check('email sections per spec', /WHAT I NEED FROM YOU/.test(mail.body) && /WHAT YOU CAN DO RIGHT NOW/.test(mail.body));
check('email has client ask from CLIENT flag + mileage + dependents', /1099-R account was closed/.test(mail.body) && /mileage log/.test(mail.body) && /dependent/.test(mail.body), mail.body);
check('email keeps internal notes out (no x,x99 / review wording)', !/x,x99|identical to|preparer-approved/.test(mail.body));
check('email sign-off + tax line, never personal number', /24555 Southfield Rd, Suite 220/.test(mail.body) && /\(248\) 387-9226/.test(mail.body) && !/690-6860/.test(mail.body));
check('email footer: ADA 42 U.S.C. 12101 + IRC 7216, no HIPAA', /12101/.test(mail.body) && /7216/.test(mail.body) && !/HIPAA/.test(mail.body));
const wt = w.made.sheets.find(s => /^WT Inbox/.test(s.title));
check('Work Tracker inbox sheet with spec columns and owners',
  wt && wt.rows[0].join(',') === 'action,project,task,waiting,category,due,link,match' && wt.rows.some(r => r[3] === 'Client') && wt.rows.some(r => /8867/.test(r[2])), wt);
check('client list "Agent status" updated', w.made.list[0][6] === 'Agent status', w.made.list);
check('identity numbers never sent to AI', w.claudeCalls.every(c => !c.includes('123-45-6789')));
// enter mode untouched: R1 still uses signed-off approved values only
check('Enter-mode return unaffected', w.call({action: 'load', token: T, returnId: 'R1'}).mode === 'ENTER');

// residency unclear: school district withheld from the AI and from allowed values
const w2 = world(); w2.tables.ENTRIES.push({returnId: 'R2', form: '1040', line: '1a', lineLabel: 'Wages', sourceField: 'W-2 box 1', sourceValue: '100.50', sourceDocumentId: 'D', preparerStatus: 'PROPOSED'});
w2.call({action: 'school', token: T, returnId: 'R2', district: '63290'});
w2.call({action: 'mode', token: T, returnId: 'R2', mode: 'DRAFT', residency: 'unclear (lives abroad)'});
let seen = null; w2.g.agentClaude_ = (s, c) => { seen = JSON.parse(c); return JSON.stringify({action: 'select', ref: 'sd', value: '63290'}); };
const r2 = w2.call({action: 'start', token: T, returnId: 'R2'}).runId;
const s2 = w2.call({action: 'step', token: T, runId: r2, observation: {...P(), elements: [{ref: 'sd', tag: 'select', name: 'school_district', label: 'School district', options: [{value: '63290', text: '63290 Walled Lake'}]}]}});
check('residency unclear: AI told, district blank', seen.RESIDENCY === 'unclear' && seen.SCHOOL_DISTRICT === '', seen && seen.RESIDENCY);
check('residency unclear: school district pick refused', s2.action === 'refused', s2);

// balance notices
const b1 = w.call({action: 'balanceNotice', token: T, returnId: 'R2', amount: '1,780', bankruptcy: true});
const bk = w.made.drafts[w.made.drafts.length - 1].body;
check('bankruptcy notice = no demand, 362(a)(6), Form 410, case details', b1.ok && /NOT a request for payment/.test(bk) && /362\(a\)\(6\)/.test(bk) && /Form 410/.test(bk) && /case number/.test(bk), bk);
w.call({action: 'balanceNotice', token: T, returnId: 'R2', amount: '39.95', reason: 'TOP'});
check('TOP intercept notice: refund-transfer fee stays on account', /Treasury Offset Program/.test(w.made.drafts[w.made.drafts.length - 1].body));
check('balance notice needs amount', /amount/.test(w.call({action: 'balanceNotice', token: T, returnId: 'R2', amount: ''}).error));

// a Google permission not approved yet: run still finishes, other outputs still made, error reported plainly
const w3 = world({googleDenied: true}); w3.call({action: 'mode', token: T, returnId: 'R1', mode: 'DRAFT'});
w3.g.agentClaude_ = () => JSON.stringify({action: 'finished', message: 'done'});
const r3 = w3.call({action: 'start', token: T, returnId: 'R1'}).runId;
const s3 = w3.call({action: 'step', token: T, runId: r3, observation: P()});
check('denied Docs permission: DRAFT_READY, email still drafted, error listed', s3.status === 'DRAFT_READY' && s3.outputs.checklistEmail && /draftDoc/.test(s3.outputs.errors.join()), s3.outputs);
check('redo outputs action works', w.call({action: 'draftOutputs', token: T, runId: st.runId}).outputs.draftDoc);
check('redo outputs refused for Enter-mode run', /Draft prep/.test(w.call({action: 'draftOutputs', token: T, runId: (() => { w.call({action: 'mode', token: T, returnId: 'R1', mode: 'ENTER'}); return w.call({action: 'start', token: T, returnId: 'R1'}).runId; })()}).error || ''));

console.log('PASS', pass.length, '\n ' + pass.join('\n '));
console.log('FAIL', fail.length, '\n ' + fail.join('\n '));
process.exit(fail.length ? 1 : 0);
