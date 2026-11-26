// Crispus Mundo Tax Agent — phone & computer app. Talks only to your Tax Platform (Apps Script, your Google account).
const SERVER = 'https://script.google.com/macros/s/AKfycbwfNyYoPU947Zj2n_BJyEvXefdj6QkJjp_tIuVojSxoItl3wy5vI02M6Y7CBdvKgSJf/exec';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
let token = sessionStorage.getItem('mta') || '', poll = null, openRun = '';
const msg = s => { $('msg').textContent = s; };

async function api(action, body = {}) {
  const r = await fetch(SERVER, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({action, token, ...body})});
  const j = await r.json();
  if (!j.ok) { if (/STAFF_SESSION_EXPIRED/.test(j.error || '')) out(); throw Error(String(j.error).replace('STAFF_SESSION_EXPIRED: ', '')); }
  return j;
}
function out() { token = ''; sessionStorage.removeItem('mta'); clearInterval(poll); $('work').classList.add('hidden'); $('signin').classList.remove('hidden'); }
function show(who) { $('signin').classList.add('hidden'); $('work').classList.remove('hidden'); $('who').textContent = who || ''; }

$('go').onclick = async () => {
  try { const j = await api('signin', {email: $('email').value.trim(), pin: $('pin').value}); $('pin').value = '';
    token = j.token; sessionStorage.setItem('mta', token); sessionStorage.setItem('mtaWho', j.user.name);   // gone when the app closes
    show(j.user.name); await load(); } catch (e) { msg(e.message); }
};
$('out').onclick = async () => { try { await api('signout'); } catch (_) {} out(); };
$('refresh').onclick = () => load().catch(e => msg(e.message));

async function load() {
  const [r, rs] = await Promise.all([api('returns'), api('runs')]);
  $('rets').innerHTML = r.returns.map(x => `<div class="ret" data-r="${esc(x.returnId)}">${x.ready ? '<span class="ok">Ready</span>' : '<span class="bad">Not ready</span>'} · <b>${esc(x.client)}</b> ${esc(x.taxYear)} <span class="pill">${esc(x.returnType || '')}</span> <span class="pill ${x.mode === 'DRAFT' ? 'draft' : ''}">${x.mode === 'DRAFT' ? 'Draft prep' : 'Enter signed-off'}</span>` +
    (x.ready ? '' : `<br><small>${x.blockers.map(esc).join(' · ')}</small>`) + '</div>').join('') || '<p class="muted">No returns assigned to you.</p>';
  $('runs').innerHTML = rs.runs.map(x => `<div class="ret" data-run="${esc(x.runId)}"><b>${esc(x.client)}</b> <span class="pill">${esc(String(x.status).replace(/_/g, ' ').toLowerCase())}</span> ${x.mode === 'DRAFT' ? '<span class="pill draft">draft</span>' : ''} <small>step ${x.steps} · ${esc(String(x.updatedAt).slice(0, 16).replace('T', ' '))}</small></div>`).join('') || 'No runs yet.';
  document.querySelectorAll('[data-r]').forEach(d => d.onclick = () => ret(d.dataset.r).catch(e => msg(e.message)));
  document.querySelectorAll('[data-run]').forEach(d => d.onclick = () => runView(d.dataset.run).catch(e => msg(e.message)));
}
async function ret(id) {
  const j = await api('load', {returnId: id});
  const draft = j.mode === 'DRAFT';
  const lines = j.documents.map(d => `<b>${esc(d.doc)}</b><ul>${d.lines.map(l => `<li>${esc(l.label)}: ${esc(l.value)}${draft && l.status && l.status !== 'APPROVED' ? ` <span class="pill">${esc(l.status.toLowerCase())}</span>` : ''}</li>`).join('')}</ul>`).join('');
  $('retDetail').innerHTML = `<div class="card"><h2>${esc(j.client)} ${esc(j.taxYear)}</h2>
    <small>What should the agent do?</small>
    <select id="mode"><option value="ENTER"${draft ? '' : ' selected'}>Enter a signed-off return (original)</option><option value="DRAFT"${draft ? ' selected' : ''}>Draft prep — prepare a DRAFT for my review (Spec v1)</option></select>
    <div id="resBox" class="${draft ? '' : 'hidden'}"><small>Residency</small><select id="res"><option value="clear"${j.residency === 'unclear' ? '' : ' selected'}>Clear — fill state pop-ups (school district)</option><option value="unclear"${j.residency === 'unclear' ? ' selected' : ''}>Unclear / lives abroad — leave state pop-up blank and flag</option></select></div>
    <button id="modeSave" class="ghost">Save choice</button>` +
    (j.ready
      ? (draft ? '<p class="ok">Ready for Draft prep. The agent prepares a draft only — it leaves the return Incomplete and never answers Form 8867.</p>'
               : '<p class="ok">Signed off in Crispus Mundo review — ready for SuccessTax.</p>') + (lines || '<p class="muted">No current-year lines on file in the Tax Platform — the agent will only do the roll-forward check and flags.</p>') +
        `<small>Michigan school district</small><input id="sd" value="${esc(j.schoolDistrict)}" placeholder="e.g. 63290 Walled Lake"><button id="sdSave" class="ghost">Save district</button>`
      : '<p class="bad">Not ready yet:</p><ul>' + j.blockers.map(b => `<li>${esc(b)}</li>`).join('') + '</ul>') +
    `<button id="ctxBtn" class="ghost">Load client context (Drive, notes, Gmail)</button><div id="ctx"></div>
    <details><summary><small>Balance / past-fees notice (Gmail draft, unsent)</small></summary>
      <input id="balAmt" placeholder="Amount, e.g. 1780" inputmode="decimal">
      <select id="balWhy"><option value="">Unpaid preparation fees</option><option value="TOP">Refund intercepted (Treasury Offset) — refund-transfer fee unpaid</option></select>
      <label class="chk"><input id="balBk" type="checkbox"> Client is in bankruptcy (pre-petition fees: notice only, no demand)</label>
      <button id="balGo" class="ghost">Draft the notice</button></details></div>`;
  $('mode').onchange = () => $('resBox').classList.toggle('hidden', $('mode').value !== 'DRAFT');
  $('modeSave').onclick = async () => { try { await api('mode', {returnId: id, mode: $('mode').value, residency: $('res').value}); msg('Saved. The Chrome extension will use this when you press Start.'); await load(); await ret(id); } catch (e) { msg(e.message); } };
  const b = $('sdSave'); if (b) b.onclick = async () => { await api('school', {returnId: id, district: $('sd').value}); msg('Saved.'); };
  $('ctxBtn').onclick = async () => { try { const c = await api('context', {returnId: id}); const li = a => a.map(f => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name || f.subject)}</a> <small>${esc(f.updated || f.date || '')}</small></li>`).join('');
    $('ctx').innerHTML = (c.spouse ? `<p><small>Spouse: ${esc(c.spouse)} — a joint return may be filed under the spouse's name.</small></p>` : '') +
      `<b>Client folder</b> ${c.folder ? `<a href="${esc(c.folder.url)}" target="_blank" rel="noopener">${esc(c.folder.name)}</a>` : '<small>not found</small>'}<ul>${li(c.drive)}</ul>` +
      `<b>FIRM INTERNAL notes</b><ul>${li(c.internal) || '<li><small>none yet</small></li>'}</ul><b>Gmail (IRS letters, transcripts, documents)</b><ul>${li(c.gmail) || '<li><small>none found</small></li>'}</ul>` +
      (c.errors.length ? `<p class="bad"><small>${c.errors.map(esc).join('<br>')}</small></p>` : ''); } catch (e) { msg(e.message); } };
  $('balGo').onclick = async () => { try { const r = await api('balanceNotice', {returnId: id, amount: $('balAmt').value, reason: $('balWhy').value, bankruptcy: $('balBk').checked});
    msg('Notice saved as a Gmail draft (not sent).'); $('ctx').insertAdjacentHTML('beforebegin', `<p><a href="${esc(r.draft)}" target="_blank" rel="noopener">Open the notice draft in Gmail</a></p>`); } catch (e) { msg(e.message); } };
}
async function runView(id) {
  openRun = id; clearInterval(poll);
  const draw = async () => {
    const r = (await api('run', {runId: id})).run;
    $('runDetail').innerHTML = `<div class="card"><h2>${esc(r.client)} — ${esc(String(r.status).replace(/_/g, ' ').toLowerCase())}</h2><small>Step ${r.steps} of ${r.maxSteps} max · started by ${esc(r.startedBy)}</small>` +
      (r.note ? `<p>${esc(r.note)}</p>` : '') + (r.mode === 'DRAFT' ? draftView(r) : '') + `<pre>${r.transcript.slice().reverse().map(t => `${t.refused ? '⛔' : '✓'} ${t.n}. ${esc(t.did)}${t.refused ? ' — ' + esc(t.refused) : ''}`).join('\n')}</pre>` +
      (r.status === 'RUNNING' ? '<button id="p" class="ghost">⏸ Pause</button><button id="s" class="stop">■ Stop</button>' : '') + '</div>';
    if ($('redo')) $('redo').onclick = () => api('draftOutputs', {runId: id}).then(draw).catch(e => msg(e.message));
    if ($('p')) { $('p').onclick = () => api('pause', {runId: id}).then(draw); $('s').onclick = () => api('stop', {runId: id}).then(draw); }
    if (r.status !== 'RUNNING') clearInterval(poll);
  };
  await draw(); poll = setInterval(() => draw().catch(() => {}), 5000);
}
function draftView(r) {
  const o = r.outputs || {}, link = (u, t) => u ? `<li><a href="${esc(u)}" target="_blank" rel="noopener">${t}</a></li>` : '';
  const tot = Object.keys(r.totals || {}).map(k => `${esc(k)}: ${esc(r.totals[k])}`).join(' · ');
  return (tot ? `<p><small>Refund meter: ${tot}</small></p>` : '') +
    ((r.flags || []).length ? `<b>Flags written by the agent</b><ol>${r.flags.map(f => `<li><span class="pill">${esc(f.category)}</span> ${esc(f.text)}</li>`).join('')}</ol>` : '') +
    ((r.rollForward || []).length ? `<b>Carried over from prior year</b><ul>${r.rollForward.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '') +
    (r.status === 'DRAFT_READY' ? `<b>Outputs</b> <small>(${esc(o.flagCount || 0)} numbered flags in the draft doc)</small><ul>${link(o.draftDoc, 'UNFINISHED return draft — FIRM INTERNAL (never shared)')}${link(o.checklistEmail, 'Client checklist email — Gmail draft, unsent')}${link(o.workTracker, 'Work Tracker inbox rows')}${o.clientList ? `<li>Clients With Incomplete Work: ${esc(o.clientList)}</li>` : ''}</ul>` +
      ((o.errors || []).length ? `<p class="bad"><small>Not made: ${o.errors.map(esc).join('<br>')}</small></p>` : '') + '<button id="redo" class="ghost">Make the outputs again</button>' : '');
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
let promptEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptEvt = e;
  $('install').innerHTML = '<button id="inst">Install this app on this device</button>'; $('inst').onclick = () => promptEvt.prompt(); });
if (/iphone|ipad/i.test(navigator.userAgent)) $('install').textContent = 'iPhone/iPad: tap Share → Add to Home Screen to install this app.';
if (token) { show(sessionStorage.getItem('mtaWho')); load().catch(e => msg(e.message)); }
