/**
 * MundoTaxAgentNav.gs — Crispus Mundo Tax Agent v1.6.0 "SuccessTax navigation lessons" (additive file, Dec 4, 2026)
 *
 * Teaches the agent how the preparer's assistant actually moves through SuccessTax, learned on live returns
 * (Warren Mitchell 2025, Dec 1 and Dec 4, 2026). Function 1: open the client and reach a form.
 *
 * Adds only. Nothing is removed or renamed:
 *  - appends the lessons to MTA.SYSTEM and MTD.SYSTEM (both modes), once;
 *  - lets the search-field list pick "Primary Last Name" / "Spouse Last Name" (FORM_NAV is widened, never narrowed);
 *  - adds the step "dblclick" (needed to open a client row) — it passes the exact same safety checks as "click".
 * Off switch: script property MTN_OFF=Y (the agent then behaves exactly as v1.5).
 */
var MTN = {
  VERSION: '1.6.0',
  LESSONS:
    '\nSUCCESSTAX NAVIGATION LESSONS (learned on live returns — follow them):\n' +
    'A. FIND THE CLIENT: Clients list > the FIND/SEARCH field list starts on "SSN". First select "PRIMARY LAST NAME" in that list, ' +
    'then type the last name in the search box, then click SEARCH. If not found, select "SPOUSE LAST NAME" and search again.\n' +
    'B. OPEN THE CLIENT: a single click on the client row does nothing. Use action "dblclick" on the client name to open Manage Returns. ' +
    'Check it opened: the page shows "MANAGE RETURNS" and the Primary Name you searched for.\n' +
    'C. EDIT: click Edit. The "CHOOSE THE RETURN ENTRY MODE" page appears: Direct Input must be selected (it may be the only choice — ' +
    'a return with an override cannot use Interview), then click SAVE AND CONTINUE. Check: the header says "Taxpayer: <NAME>" and Taxyear.\n' +
    'D. OPEN A FORM: click the "Filed Forms" tab on the left, then the form name (e.g. Schedule C). The "Forms" links in the right-hand ' +
    'panel often do not respond — use the left Filed Forms list. Schedule C opens as a summary table: click the pencil (edit) on the row.\n' +
    'E. WAIT: after every click that loads or saves, a "Processing..." box covers the page. Use action "wait" until it is gone before ' +
    'reading or typing. Never act while it shows.\n' +
    'F. VERIFY A SAVE: after Save, read the Federal Tax Summary (Total Income, AGI, Total Tax, Payments, Refund/Owe) and confirm it changed ' +
    'as expected; if nothing changed, the save did not take — ask_preparer.\n' +
    'G. OVERRIDES: a value shown with a green box and an override icon was overridden by a person. Do not change it; flag it (REVIEW).\n' +
    'H. Labels "(**) Pulled from TY <year>" mean carried from last year (see roll-forward rules).\n' +
    'Allowed extra action: "dblclick" (same rules as click; use it only to open a client row).',
  NAV_OPTIONS: /^(primary last name|spouse last name|last four digit ssn|direct input)$/i
};

function mtnOff_() {
  try { return PropertiesService.getScriptProperties().getProperty('MTN_OFF') === 'Y'; } catch (e) { return false; }
}

(function mtnInstall_() {
  if (typeof MTA === 'undefined' || mtnOff_()) return;
  if (MTA.SYSTEM && MTA.SYSTEM.indexOf('SUCCESSTAX NAVIGATION LESSONS') < 0) MTA.SYSTEM += MTN.LESSONS;
  if (typeof MTD !== 'undefined' && MTD.SYSTEM && MTD.SYSTEM.indexOf('SUCCESSTAX NAVIGATION LESSONS') < 0) MTD.SYSTEM += MTN.LESSONS;
  if (MTA.FORM_NAV && !MTA.__mtnNav) {
    MTA.FORM_NAV = new RegExp('(?:' + MTA.FORM_NAV.source + ')|' + MTN.NAV_OPTIONS.source, 'i');
    MTA.__mtnNav = true;
  }
})();

// "dblclick" goes through the same checks as "click" (blocked words, 8867, Complete, password/file).
if (typeof mtaCheck_ === 'function' && !mtaCheck_.__mtn) {
  var _mtn_check = mtaCheck_;
  mtaCheck_ = function (act, obs, approved, allowed, docKeys) {
    if (!mtnOff_() && act && String(act.action) === 'dblclick') {
      var copy = {}; for (var k in act) copy[k] = act[k];
      copy.action = 'click';
      var r = _mtn_check(copy, obs, approved, allowed, docKeys);
      if (r && r.ok && r.act) r.act.action = 'dblclick';
      return r;
    }
    return _mtn_check(act, obs, approved, allowed, docKeys);
  };
  mtaCheck_.__mtn = true;
}
