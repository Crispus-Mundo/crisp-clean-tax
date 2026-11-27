/* =====================================================================
 * Crispus Mundo Tax Agent — Tax Rules Library (v1.4, Nov 26 2026)
 *
 * What it does
 *  - Keeps the official figures the agent checks returns against (standard
 *    deduction, EIC, child tax credit, mileage, limits…) in the sheet
 *    TAX_RULES, one row per rule per tax year, each with its official source
 *    link and the exact sentence it came from.
 *  - Every week (mtrWeekly, time trigger) it reads the official pages listed in
 *    TAX_RULE_SOURCES. When a page changed, the AI pulls out any new or changed
 *    figures. A figure is kept only if the exact sentence it came from is
 *    really on the page (no made-up numbers).
 *  - Changes from IRS pages (irs.gov) apply automatically and the owner gets
 *    an alert email afterwards with direct links. Changes from any other
 *    source are saved as PENDING until approved in the app.
 *  - The draft agent gets the ACTIVE rules for the return's year and uses them
 *    only to CHECK the return and flag problems. It never types them in.
 *  - It never rewrites code. Old values are kept (SUPERSEDED), never deleted.
 * ===================================================================== */

var MTR = {
  SHEET: 'TAX_RULES',
  HEADERS: ['id', 'key', 'taxYear', 'label', 'value', 'status', 'source', 'quote', 'updatedAt', 'by', 'note'],
  SRC_SHEET: 'TAX_RULE_SOURCES',
  SRC_HEADERS: ['url', 'topic', 'lastHash', 'lastChecked', 'lastResult'],
  LOG_SHEET: 'TAX_RULE_CHANGES',
  LOG_HEADERS: ['at', 'key', 'taxYear', 'oldValue', 'newValue', 'status', 'source', 'quote', 'by'],
  SOURCES: [
    ['https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/eitc-income-limits-maximum-credit-amounts-and-tax-law-updates', 'EIC limits and maximum credits'],
    ['https://www.irs.gov/newsroom/news-releases-for-current-month', 'IRS news releases (inflation adjustments, mileage, new law)'],
    ['https://www.irs.gov/tax-professionals/standard-mileage-rates', 'Standard mileage rates'],
    ['https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill', 'TY2026 inflation adjustments (Rev. Proc. 2025-32)']
  ],
  SYSTEM: 'You read an official tax web page and report tax figures it states, for a tax preparer\'s rules library. ' +
    'Report ONLY figures the page states explicitly for a specific tax year, in these areas: standard deduction, earned income credit ' +
    '(maximum credit by number of children, investment income limit, AGI limits), child tax credit and refundable additional child tax credit, ' +
    'credit for other dependents, standard mileage rates, preparer due diligence penalty, social security wage base, and other individual ' +
    'filing amounts a preparer checks. Use the KNOWN_KEYS spelling when the figure matches one; otherwise make a short lowercase key with dots ' +
    '(e.g. "std_deduction.single"). For each figure give "quote": the exact sentence or table text from the page that states it, copied ' +
    'character for character (it is checked against the page). Skip anything you are not sure of. Do not report figures that match CURRENT. ' +
    'Reply with ONE JSON object only: {"changes":[{"key":"…","taxYear":2026,"label":"plain English","value":"16100","quote":"…"}]}',
  SEED_SRC: {
    ty26: 'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill',
    eitc: 'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/eitc-income-limits-maximum-credit-amounts-and-tax-law-updates',
    mile26: 'https://www.irs.gov/newsroom/irs-sets-2026-business-standard-mileage-rate-at-725-cents-per-mile-up-25-cents',
    mile: 'https://www.irs.gov/tax-professionals/standard-mileage-rates'
  }
};

/* ---------- labels for the standard keys ---------- */
var MTR_LABELS = {
  'std_deduction.single': 'Standard deduction — single / married filing separately',
  'std_deduction.mfj': 'Standard deduction — married filing jointly / surviving spouse',
  'std_deduction.hoh': 'Standard deduction — head of household',
  'eic.max.0': 'EIC maximum — no qualifying children', 'eic.max.1': 'EIC maximum — 1 qualifying child',
  'eic.max.2': 'EIC maximum — 2 qualifying children', 'eic.max.3': 'EIC maximum — 3 or more qualifying children',
  'eic.investment_income_limit': 'EIC investment income limit',
  'ctc.per_child': 'Child tax credit per qualifying child', 'actc.refundable_max': 'Refundable additional child tax credit per child (max)',
  'mileage.business': 'Standard mileage rate — business (cents per mile)'
};

/* Seed figures, each checked against irs.gov on Nov 26 2026. */
function mtrSeedRows_() {
  var S = MTR.SEED_SRC, rows = [];
  function add(key, y, v, src, quote) { rows.push({ key: key, taxYear: y, value: String(v), source: src, quote: quote || '' }); }
  // standard deduction
  [[2023, 13850, 27700, 20800], [2024, 14600, 29200, 21900], [2025, 15750, 31500, 23625], [2026, 16100, 32200, 24150]].forEach(function (r) {
    var src = r[0] >= 2025 ? S.ty26 : 'https://www.irs.gov/newsroom/irs-provides-tax-inflation-adjustments-for-tax-year-' + r[0];
    add('std_deduction.single', r[0], r[1], src); add('std_deduction.mfj', r[0], r[2], src); add('std_deduction.hoh', r[0], r[3], src);
  });
  // EIC maximums + investment income limit
  [[2023, 600, 3995, 6604, 7430, 11000], [2024, 632, 4213, 6960, 7830, 11600], [2025, 649, 4328, 7152, 8046, 11950], [2026, 664, 4427, 7316, 8231, 12200]].forEach(function (r) {
    for (var k = 0; k < 4; k++) add('eic.max.' + k, r[0], r[k + 1], S.eitc);
    add('eic.investment_income_limit', r[0], r[5], S.eitc);
  });
  // child tax credit (OBBB raised it to $2,200 from 2025)
  [[2023, 2000, 1600], [2024, 2000, 1700], [2025, 2200, 1700], [2026, 2200, 1700]].forEach(function (r) {
    add('ctc.per_child', r[0], r[1], 'https://www.irs.gov/credits-deductions/individuals/child-tax-credit');
    add('actc.refundable_max', r[0], r[2], 'https://www.irs.gov/credits-deductions/individuals/child-tax-credit');
  });
  // business mileage
  [[2023, 65.5], [2024, 67], [2025, 70], [2026, 72.5]].forEach(function (r) { add('mileage.business', r[0], r[1], r[0] === 2026 ? S.mile26 : S.mile); });
  return rows;
}

/* ---------- sheets ---------- */
function mtrSheet_(name, headers) {
  var ss = db_(), sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function mtrRead_(name, headers) {
  var v = mtrSheet_(name, headers).getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) { var o = { _row: i + 1 }; headers.forEach(function (h, j) { o[h] = v[i][j]; }); out.push(o); }
  return out;
}
function mtrWriteRow_(name, headers, rowNum, o) {
  mtrSheet_(name, headers).getRange(rowNum, 1, 1, headers.length).setValues([headers.map(function (h) { return o[h] === undefined ? '' : o[h]; })]);
}
function mtrAppend_(name, headers, o) {
  mtrSheet_(name, headers).appendRow(headers.map(function (h) { return o[h] === undefined ? '' : o[h]; }));
}
function mtrNow_() { return new Date().toISOString(); }

/** Fill TAX_RULES and TAX_RULE_SOURCES the first time. Safe to call again (adds only what is missing). */
function mtrEnsure_() {
  var have = {};
  mtrRead_(MTR.SHEET, MTR.HEADERS).forEach(function (r) { have[r.key + '|' + r.taxYear] = 1; });
  mtrSeedRows_().forEach(function (s) {
    if (have[s.key + '|' + s.taxYear]) return;
    mtrAppend_(MTR.SHEET, MTR.HEADERS, { id: 'TR_' + Utilities.getUuid().slice(0, 8), key: s.key, taxYear: s.taxYear, label: MTR_LABELS[s.key] || s.key,
      value: s.value, status: 'ACTIVE', source: s.source, quote: s.quote, updatedAt: mtrNow_(), by: 'seed (checked on irs.gov Nov 26 2026)', note: '' });
  });
  var srcHave = {};
  mtrRead_(MTR.SRC_SHEET, MTR.SRC_HEADERS).forEach(function (r) { srcHave[r.url] = 1; });
  MTR.SOURCES.forEach(function (s) { if (!srcHave[s[0]]) mtrAppend_(MTR.SRC_SHEET, MTR.SRC_HEADERS, { url: s[0], topic: s[1] }); });
}

/** ACTIVE rules for one tax year → { key: {label, value, source} } (for the agent prompt). */
function mtrForYear_(taxYear) {
  try {
    mtrEnsure_();
    var out = {};
    mtrRead_(MTR.SHEET, MTR.HEADERS).forEach(function (r) {
      if (String(r.status) === 'ACTIVE' && Number(r.taxYear) === Number(taxYear)) out[r.key] = { label: r.label, value: String(r.value), source: r.source };
    });
    return out;
  } catch (e) { return {}; }
}

function mtrIsIrs_(url) { return /^https:\/\/([a-z0-9-]+\.)*irs\.gov\//i.test(String(url || '')); }

function mtrPageText_(html) {
  return String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|li|tr|h\d|td|th)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&ndash;|&mdash;/g, '-')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
function mtrSquash_(s) { return String(s || '').replace(/\s+/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim().toLowerCase(); }
function mtrHash_(s) {
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s);
  return d.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('').slice(0, 24);
}

/** Apply one validated change. Returns the log entry or null if it was not a change. */
function mtrApply_(c, sourceUrl, by) {
  var rules = mtrRead_(MTR.SHEET, MTR.HEADERS);
  var cur = rules.filter(function (r) { return r.key === c.key && Number(r.taxYear) === Number(c.taxYear) && String(r.status) === 'ACTIVE'; })[0];
  if (cur && String(cur.value) === String(c.value)) return null;
  var auto = mtrIsIrs_(sourceUrl);
  if (!auto) {   // other sources wait for approval; don't duplicate an identical pending row
    var dup = rules.some(function (r) { return r.key === c.key && Number(r.taxYear) === Number(c.taxYear) && String(r.status) === 'PENDING' && String(r.value) === String(c.value); });
    if (dup) return null;
  }
  if (cur && auto) { cur.status = 'SUPERSEDED'; cur.note = 'Replaced ' + mtrNow_().slice(0, 10) + ' by ' + c.value; mtrWriteRow_(MTR.SHEET, MTR.HEADERS, cur._row, cur); }
  var status = auto ? 'ACTIVE' : 'PENDING';
  mtrAppend_(MTR.SHEET, MTR.HEADERS, { id: 'TR_' + Utilities.getUuid().slice(0, 8), key: c.key, taxYear: c.taxYear, label: c.label || MTR_LABELS[c.key] || c.key,
    value: c.value, status: status, source: sourceUrl, quote: c.quote, updatedAt: mtrNow_(), by: by, note: auto ? 'Applied automatically (official IRS source)' : 'Waiting for approval' });
  var log = { at: mtrNow_(), key: c.key, taxYear: c.taxYear, oldValue: cur ? cur.value : '', newValue: c.value, status: status, source: sourceUrl, quote: c.quote, by: by };
  mtrAppend_(MTR.LOG_SHEET, MTR.LOG_HEADERS, log);
  return log;
}

/** Check every source now. Called weekly by the trigger, or from the app (owner). */
function mtrCheckAll_(by) {
  mtrEnsure_();
  if (typeof cgAiPaused_ === 'function' && cgAiPaused_()) return { ok: false, error: 'AI is paused in the Tax Platform (kill switch).' };
  var started = Date.now(), applied = [], notes = [];
  var known = mtrRead_(MTR.SHEET, MTR.HEADERS).filter(function (r) { return String(r.status) === 'ACTIVE'; });
  var knownKeys = {}; known.forEach(function (r) { knownKeys[r.key] = 1; });
  mtrRead_(MTR.SRC_SHEET, MTR.SRC_HEADERS).forEach(function (s) {
    if (!s.url || Date.now() - started > 240000) return;   // stay inside the 6-minute Apps Script limit
    var result = '';
    try {
      var res = UrlFetchApp.fetch(String(s.url), { muteHttpExceptions: true, followRedirects: true });
      if (res.getResponseCode() !== 200) throw new Error('page returned ' + res.getResponseCode());
      var text = mtrPageText_(res.getContentText());
      var hash = mtrHash_(text);
      if (hash === String(s.lastHash)) { result = 'no change'; }
      else {
        var current = {}; known.forEach(function (r) { current[r.key + ' ' + r.taxYear] = String(r.value); });
        var raw = agentClaude_(MTR.SYSTEM, JSON.stringify({ PAGE_URL: s.url, KNOWN_KEYS: Object.keys(knownKeys), CURRENT: current, PAGE: text.slice(0, 45000) }), 2500);
        var got = {}; try { got = JSON.parse(String(raw).match(/\{[\s\S]*\}/)[0]); } catch (e) { got = { changes: [] }; }
        var page = mtrSquash_(text), n = 0, skipped = 0;
        (got.changes || []).slice(0, 40).forEach(function (c) {
          var key = String(c.key || '').toLowerCase().trim(), year = Number(c.taxYear), value = String(c.value == null ? '' : c.value).replace(/[$,\s]/g, '');
          var quote = String(c.quote || '').trim();
          var ok = /^[a-z0-9_.]{3,60}$/.test(key) && year >= 2015 && year <= 2040 && /^-?\d+(\.\d+)?%?$/.test(value) &&
            quote.length >= 8 && page.indexOf(mtrSquash_(quote)) > -1;
          if (!ok) { skipped++; return; }
          var lg = mtrApply_({ key: key, taxYear: year, value: value, label: String(c.label || '').slice(0, 120), quote: quote.slice(0, 400) }, String(s.url), by);
          if (lg) { applied.push(lg); n++; }
        });
        result = n ? n + ' change(s)' : 'page changed, no new figures';
        if (skipped) result += ' (' + skipped + ' unverified figure(s) ignored)';
        s.lastHash = hash;
      }
    } catch (e) { result = 'error: ' + String(e.message || e).slice(0, 150); }
    s.lastChecked = mtrNow_(); s.lastResult = result;
    mtrWriteRow_(MTR.SRC_SHEET, MTR.SRC_HEADERS, s._row, s);
    notes.push(String(s.topic || s.url) + ': ' + result);
  });
  if (applied.length) mtrAlert_(applied);
  try { PropertiesService.getScriptProperties().setProperty('MTR_LAST_CHECK', JSON.stringify({ at: mtrNow_(), changes: applied.length, notes: notes })); } catch (e) {}
  return { ok: true, changes: applied, notes: notes };
}

/** Alert email to the owner (internal alert: no client disclosure needed). Direct links, no figures beyond the rule values. */
function mtrAlert_(applied) {
  try {
    var to = Session.getEffectiveUser().getEmail();
    var sheetUrl = db_().getUrl ? db_().getUrl() : '';
    var rows = applied.map(function (a) {
      return '<tr><td style="padding:6px;border-bottom:1px solid #eee">' + a.taxYear + '</td><td style="padding:6px;border-bottom:1px solid #eee">' + (MTR_LABELS[a.key] || a.key) +
        '</td><td style="padding:6px;border-bottom:1px solid #eee">' + (a.oldValue || '—') + ' → <b>' + a.newValue + '</b></td><td style="padding:6px;border-bottom:1px solid #eee">' +
        (a.status === 'ACTIVE' ? 'Applied (IRS)' : 'Needs your approval') + '</td><td style="padding:6px;border-bottom:1px solid #eee"><a href="' + a.source + '">source</a></td></tr>';
    }).join('');
    var html = '<div style="font-family:Arial,sans-serif;color:#1c2541;max-width:680px"><div style="background:#1c2541;color:#fff;padding:12px 16px"><b>Crispus Mundo Tax Agent</b> · Tax rules updated</div>' +
      '<p>The weekly check of official IRS pages found ' + applied.length + ' change(s). IRS changes are already in use by the agent; old values are kept as "superseded".</p>' +
      '<table style="border-collapse:collapse;font-size:14px"><tr style="background:#f3efe2"><th align="left" style="padding:6px">Year</th><th align="left" style="padding:6px">Rule</th><th align="left" style="padding:6px">Change</th><th align="left" style="padding:6px">Status</th><th></th></tr>' + rows + '</table>' +
      '<p><a href="https://crispus-mundo.github.io/crisp-clean-tax/agent/">Open the Tax Agent app → Tax rules</a>' + (sheetUrl ? ' · <a href="' + sheetUrl + '">Open the TAX_RULES sheet</a>' : '') + '</p>' +
      '<p style="font-size:12px;color:#666">If a change looks wrong, mark it "Undo" in the app; the previous value comes back.</p></div>';
    GmailApp.sendEmail(to, 'Tax Agent: ' + applied.length + ' tax rule change(s) applied', 'Tax rules changed — open the Tax Agent app to see them.', { htmlBody: html, name: 'Crispus Mundo Tax Agent' });
  } catch (e) {}
}

/** Weekly trigger entry point. */
function mtrWeekly() { return mtrCheckAll_('weekly IRS check'); }

/** Run once from the editor: seeds the library and installs the weekly check (Mondays ~6 AM). */
function mtrInstall() {
  mtrEnsure_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'mtrWeekly') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('mtrWeekly').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(6).create();
  return 'Tax Rules Library ready; weekly IRS check installed (Mondays ~6 AM).';
}

/* ---------- app actions ---------- */
function mtrView_(ctx) {
  mtrEnsure_();
  var rules = mtrRead_(MTR.SHEET, MTR.HEADERS);
  var log = mtrRead_(MTR.LOG_SHEET, MTR.LOG_HEADERS).slice(-25).reverse();
  var last = null; try { last = JSON.parse(PropertiesService.getScriptProperties().getProperty('MTR_LAST_CHECK') || 'null'); } catch (e) {}
  var installed = false; try { installed = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'mtrWeekly'; }); } catch (e) {}
  var clean = function (r) { return { id: r.id, key: r.key, taxYear: r.taxYear, label: r.label, value: String(r.value), status: r.status, source: r.source, quote: r.quote, updatedAt: String(r.updatedAt), by: r.by }; };
  return { ok: true, owner: mthIsOwner_(ctx), weekly: installed, lastCheck: last,
    active: rules.filter(function (r) { return r.status === 'ACTIVE'; }).map(clean),
    pending: rules.filter(function (r) { return r.status === 'PENDING'; }).map(clean),
    changes: log.map(function (l) { return { at: String(l.at), key: l.key, label: MTR_LABELS[l.key] || l.key, taxYear: l.taxYear, oldValue: String(l.oldValue), newValue: String(l.newValue), status: l.status, source: l.source, by: l.by }; }) };
}
function mtrOwner_(ctx) { if (!mthIsOwner_(ctx)) throw new Error('Only the owner can change tax rules.'); }

/** Approve a PENDING rule, or undo (bring back the previous value of) an ACTIVE one. */
function mtrDecide_(ctx, id, what) {
  mtrOwner_(ctx);
  var rules = mtrRead_(MTR.SHEET, MTR.HEADERS);
  var r = rules.filter(function (x) { return x.id === id; })[0];
  if (!r) throw new Error('Rule not found.');
  var by = ctx.name || ctx.email || 'owner';
  if (what === 'approve' && r.status === 'PENDING') {
    rules.forEach(function (x) { if (x.key === r.key && Number(x.taxYear) === Number(r.taxYear) && x.status === 'ACTIVE') { x.status = 'SUPERSEDED'; x.note = 'Replaced by approved ' + r.value; mtrWriteRow_(MTR.SHEET, MTR.HEADERS, x._row, x); } });
    r.status = 'ACTIVE'; r.note = 'Approved by ' + by + ' ' + mtrNow_().slice(0, 10); mtrWriteRow_(MTR.SHEET, MTR.HEADERS, r._row, r);
  } else if (what === 'reject' && r.status === 'PENDING') {
    r.status = 'REJECTED'; r.note = 'Rejected by ' + by + ' ' + mtrNow_().slice(0, 10); mtrWriteRow_(MTR.SHEET, MTR.HEADERS, r._row, r);
  } else if (what === 'undo' && r.status === 'ACTIVE') {
    var prev = rules.filter(function (x) { return x.key === r.key && Number(x.taxYear) === Number(r.taxYear) && x.status === 'SUPERSEDED'; }).pop();
    r.status = 'UNDONE'; r.note = 'Undone by ' + by + ' ' + mtrNow_().slice(0, 10); mtrWriteRow_(MTR.SHEET, MTR.HEADERS, r._row, r);
    if (prev) { prev.status = 'ACTIVE'; prev.note = 'Restored ' + mtrNow_().slice(0, 10); mtrWriteRow_(MTR.SHEET, MTR.HEADERS, prev._row, prev); }
  } else throw new Error('Nothing to do for that rule.');
  mtrAppend_(MTR.LOG_SHEET, MTR.LOG_HEADERS, { at: mtrNow_(), key: r.key, taxYear: r.taxYear, oldValue: '', newValue: r.value, status: what.toUpperCase(), source: r.source, quote: '', by: by });
  return mtrView_(ctx);
}
