/* Crispus Mundo Tax Agent — v1.7.0 FULL SUCCESSTAX SKILL SET (additive, Dec 4 2026).
 * Everything learned doing Warren Mitchell's 2025 return end to end, given to the agent at once:
 * open client, entry mode, pop-ups, personal/dependent saves, income, Schedule C, vehicle, home office,
 * QBI, verify totals, Michigan, messages, return PDF, filing-status read-out, hand-back.
 * Adds nothing the preparer must do herself: Mark Complete, Form 8867 answers, 8879/PINs, E-File, Email to client,
 * identity and bank numbers stay blocked. Off switch: script property MTS_OFF = Y (agent behaves exactly as v1.6). */

var MTS = {
  VERSION: '1.7.0',
  SKILLS: '\nSUCCESSTAX SKILL SET v1.7 (follow in order; read the page before each action, then verify the result):\n' +
  '1 OPEN THE CLIENT. Clients page: set FIND/SEARCH to PRIMARY LAST NAME, type the last name, search, then DOUBLE-CLICK the client row ' +
  '(a single click does nothing). You land on MANAGE RETURNS. Read Personal Info, Income Summary and the Federal/State details rows first.\n' +
  '2 ENTRY MODE. Press Edit. "Choose the return entry mode": pick Direct Input, then SAVE AND CONTINUE. If Interview is greyed out the ' +
  'return has an override — stay in Direct Input.\n' +
  '3 POP-UPS ON OPEN. State/residency pop-up: confirm the state on the approved return (Michigan full-year resident unless told otherwise). ' +
  'School district pop-up: use SCHOOL_DISTRICT; if none is given, ask_preparer. Lines marked "(**) Pulled from TY" are last year\'s numbers ' +
  'carried forward — keep them only if the approved return keeps them, otherwise flag ROLLFORWARD.\n' +
  '4 OPEN A FORM. Use the left "Filed Forms" list (the right-hand Forms links do not respond). To add a form not yet on the return use the ' +
  'Direct Input form list. After every click that loads a screen, WAIT until "Processing..." disappears.\n' +
  '5 PERSONAL INFO / DEPENDENT INFO. When SuccessTax messages say "edit and save" these screens: open, change nothing, press Save. ' +
  'Never type SSN, date of birth, bank, routing or account numbers — those boxes are the preparer\'s.\n' +
  '6 INCOME. W-2: one copy per W-2, boxes 1-6, 12, 15-17 from the approved lines. 1099-NEC/1099-K/other income: one copy per document. ' +
  'Wages that are on the approved return but have no W-2 go where the approved line says (its source label tells you the screen).\n' +
  '7 SCHEDULE C. Filed Forms -> Schedule C opens a summary table; press the pencil on the business row to edit. Line 1 gross receipts, ' +
  'then each expense line exactly as approved. Line 27a other expenses opens the "Other Expenses Summary" pop-up: one row per item, Save. ' +
  'OVERRIDES: a box with "Check here if you want to use current value" is an override. Never clear or change an override unless the ' +
  'approved return says so; if it differs from the approved figure, flag it (REVIEW) and leave it.\n' +
  '8 VEHICLE (Part IV / car and truck). In the Part IV table press the pencil -> Vehicle Information. Enter date placed in service and ' +
  'line 44a business miles (plus commuting/other miles if approved). Choose standard mileage only if the approved return says so ' +
  '(2025 rate 70 cents a mile; SuccessTax computes the dollars — never type the dollar result). Questions 45-47b (personal use, other ' +
  'vehicle, evidence, written evidence) are answered ONLY from the approved return; if not given, leave them and flag REVIEW ' +
  '("mileage log needed").\n' +
  '9 HOME OFFICE. Use the method on the approved return: simplified (square feet x $5, Schedule C line 30) or Form 8829 (actual). Enter ' +
  'only the approved square footage / amounts.\n' +
  '10 QBI (Form 8995). If messages list Form 8995, open it from Filed Forms, review, Save. Do not type figures it computes.\n' +
  '11 VERIFY EVERY SAVE. After each Save, read the Federal Tax Summary on the left (total income, AGI, tax, payments, refund/balance due) ' +
  'and say in plain words what changed. If a total does not match an expected figure on the approved return, stop and ask_preparer.\n' +
  '12 MICHIGAN. On Manage Returns the state row has a Forms button: open the MI-1040, confirm residency and school district, Save. ' +
  'City returns (for example Pontiac) are flagged for the preparer, never filed by the agent.\n' +
  '13 MESSAGES / DIAGNOSTICS. Read the SuccessTax messages list. Fix only what the approved return covers (missing save, missing approved ' +
  'figure). Anything about Form 8867, 8879, PINs, signatures, bank products or e-file is the preparer\'s — list it in your hand-back.\n' +
  '14 RETURN PDF (required — a return is not finished without it). Manage Returns -> View/Print. In "Examine, Verify and Print Return" ' +
  'check Customer Copy (and Filing Copy if the approved return asks), leave Select All checked, press "Print Selected Forms". The PDF ' +
  'opens in a new tab named like CC-<LAST>-<FIRST>-25-<number>.pdf; the Crispus Mundo panel saves it (draft copy to FIRM INTERNAL; a ' +
  'filed copy also to the client\'s "01 Filed Returns" folder). Never press "Email Customer Copy", "Email This Return" or "Export To ' +
  'Document manager".\n' +
  '15 HAND-BACK. When everything is entered and saved: do NOT mark complete. Reply finished with a plain list: what you entered, the ' +
  'Federal Tax Summary numbers, the state result, every flag, and the preparer-only items left (8867, 8879/PINs, bank info, e-file).\n' +
  '16 STATUS READ-OUT (after the preparer e-files). On Manage Returns read the FEDERAL and state rows: "Transmitted", "Queued", ' +
  '"Accepted" or "Rejected", the refund/balance, and the client payment line. Report them; change nothing.\n' +
  'Allowed extra actions for these skills: dblclick (client row), check (copy boxes), click View/Print and Print Selected Forms.\n',
  // narrow print exception: the print-PREVIEW controls are allowed; any other "print" stays blocked
  PRINT_OK: '(?<!view\\s*\\/\\s*)\\bprint\\b(?!\\s*selected\\s*forms)',
  EXTRA_BLOCK: '|e-?mail\\s+(this\\s+return|customer\\s+copy|filing\\s+copy|preparer\\s+copy)|send\\s+to\\s+(the\\s+)?client|export\\s+to\\s+document\\s+manager'
};

function mtsOff_() { try { return PropertiesService.getScriptProperties().getProperty('MTS_OFF') === 'Y'; } catch (e) { return false; } }

(function mtsInstall_() {
  if (typeof MTA === 'undefined' || mtsOff_()) return;
  if (MTA.SYSTEM && MTA.SYSTEM.indexOf('SUCCESSTAX SKILL SET') < 0) MTA.SYSTEM += MTS.SKILLS;
  if (typeof MTD !== 'undefined' && MTD.SYSTEM && MTD.SYSTEM.indexOf('SUCCESSTAX SKILL SET') < 0) MTD.SYSTEM += MTS.SKILLS;
  if (MTA.BLOCKED && !MTA.__mtsBlocked) {
    var src = MTA.BLOCKED.source.replace('\\bprint\\b', MTS.PRINT_OK);
    src = src.replace(/\)$/, MTS.EXTRA_BLOCK + ')');
    MTA.BLOCKED = new RegExp(src, 'i');
    MTA.__mtsBlocked = true;
  }
  MTA.VERSION = MTS.VERSION;
})();

/** Skill 14: a FILED return copy also goes into the client's "01 Filed Returns" folder (draft copies stay FIRM INTERNAL only). */
function mtsClientFiledFolder_(ret) {
  var c = (typeof mtdClient_ === 'function') ? mtdClient_(ret.clientId) : {};
  var fid = c && (c.driveFolderId || c.folderId || c.clientFolderId), folder = null;
  if (fid) folder = DriveApp.getFolderById(fid);
  else {
    var last = (typeof mtdLast_ === 'function') ? mtdLast_(mtaClientName_(ret.clientId)) : '';
    if (!last) return null;
    var fs = DriveApp.getFolderById(MTD.TAX_CLIENTS_FOLDER).searchFolders('title contains "' + String(last).replace(/"/g, '') + '"');
    if (fs.hasNext()) folder = fs.next();
  }
  if (!folder) return null;
  var subs = folder.getFolders();
  while (subs.hasNext()) { var s = subs.next(); if (/^01\s+Filed Returns/i.test(s.getName())) return s; }
  return folder.createFolder('01 Filed Returns');
}

if (typeof mthReturnPdf_ === 'function' && !mthReturnPdf_.__mts) {
  var _mts_pdf = mthReturnPdf_;
  mthReturnPdf_ = function (ctx, b) {
    var out = _mts_pdf(ctx, b);
    if (mtsOff_() || !b || !b.final || !out || !out.ok) return out;
    try {
      var ret = find_('RETURNS', 'id', String(b.returnId || ''));
      var dest = ret && mtsClientFiledFolder_(ret);
      if (dest) {
        var src = DriveApp.getFileById(String(out.url).match(/[-\w]{25,}/)[0]);
        var name = mtaClientName_(ret.clientId) + ' ' + ret.taxYear + ' Return — FILED (SuccessTax customer copy).pdf';
        var copy = src.makeCopy(name, dest);
        copy.setDescription('Filed return copy saved ' + mtdToday_() + ' by the Crispus Mundo Tax Agent. Not visible to the client until released.');
        out.clientUrl = copy.getUrl();
      } else out.clientNote = 'Client folder not found — copy kept in FIRM INTERNAL only.';
    } catch (e) { out.clientNote = 'Client-folder copy failed: ' + String(e && e.message || e).slice(0, 150); }
    return out;
  };
  mthReturnPdf_.__mts = true;
}
