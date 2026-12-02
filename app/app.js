/* Final Exam Preparation — study dashboard.
   All progress is saved in this browser (localStorage) + manual JSON backups (Backup page). */
(function () {
'use strict';
const META = window.META, SCHED = window.SCHEDULE, CONTENT = window.CONTENT || {};
const COURSES = META.courses, CBY = Object.fromEntries(COURSES.map(c => [c.id, c]));
CBY.other = {id: 'other', short: 'BDD', name: 'BDD presentation', color: '#64748b', chapters: [], exam: null};
const EVENTS = (META.events || []).slice().sort((a, b) => a.date.localeCompare(b.date));
const eventsOn = d => EVENTS.filter(e => e.date === d);
function eventsCard() {
  const td = todayISO(), up = EVENTS.filter(e => e.date >= td);
  if (!up.length) return '';
  return `<div class="card" style="margin-top:14px"><div class="small muted" style="font-weight:600">COMING UP BEFORE THE FINALS</div>
    <div class="evlist">${up.map(e => { const n = Math.round((new Date(e.date + 'T12:00') - new Date(td + 'T12:00')) / 864e5);
      return `<div class="ev"><span class="pill ${n <= 1 ? 'bad' : n <= 3 ? 'warn' : 'acc'}">${n === 0 ? 'TODAY' : n === 1 ? 'TOMORROW' : 'in ' + n + ' days'}</span>
        <span class="dot" style="background:${CBY[e.course] ? CBY[e.course].color : '#64748b'}"></span><b>${esc(e.label)}</b>
        <span class="small muted">${fmtDate(e.date, {weekday: 'long', day: 'numeric', month: 'long'})}</span></div>`; }).join('')}</div></div>`;
}
const KEY = 'fep_state_v1';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
const fmtDate = (iso, o) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', o || {weekday:'short', day:'numeric', month:'short'});
const nowStamp = () => new Date().toISOString();

/* ---------------- state ---------------- */
function blank() { return {tasks:{}, daysDone:{}, moved:{}, ch:{}, mocks:{}, mistakes:{}, fc:{}, grades:{}, created: nowStamp()}; }
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch (e) { S = blank(); }
for (const k of Object.keys(blank())) if (S[k] == null) S[k] = blank()[k];
function save() {
  S.updated = nowStamp();
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    // rolling daily snapshot (keeps last 7 days) as an extra safety net
    const snapKey = 'fep_snap_' + todayISO();
    localStorage.setItem(snapKey, JSON.stringify(S));
    lsKeys().filter(k => k.startsWith('fep_snap_')).sort().slice(0, -7).forEach(k => localStorage.removeItem(k));
  } catch (e) { toast('Could not save progress in this browser — use Backup → Export.'); }
}
/* In-page dialog (browser alert/confirm/prompt are blocked when the app is hosted inside claude.ai) */
function ask(msg, opts = {}) {
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'modal';
    w.innerHTML = `<div class="card dlg" role="dialog" aria-modal="true"><p>${esc(msg)}</p>${opts.input != null ? `<input id="dlgIn" type="${opts.type || 'text'}" value="${esc(String(opts.input))}">` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button id="dlgNo">Cancel</button><button class="primary" id="dlgOk">${esc(opts.ok || 'OK')}</button></div></div>`;
    document.body.appendChild(w);
    const inp = w.querySelector('#dlgIn'); (inp || w.querySelector('#dlgOk')).focus();
    const done = v => { w.remove(); res(v); };
    w.querySelector('#dlgOk').onclick = () => done(inp ? inp.value : true);
    w.querySelector('#dlgNo').onclick = () => done(inp ? null : false);
    w.onclick = e => { if (e.target === w) done(inp ? null : false); };
    w.onkeydown = e => { if (e.key === 'Escape') done(inp ? null : false); if (e.key === 'Enter' && inp) done(inp.value); };
  });
}
function lsKeys() { try { return Object.keys(localStorage); } catch (e) { return []; } }
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
const chS = (cid, n) => (S.ch[cid + ':' + n] ||= {opened:null, revised:null, attempts:[], assessments:[], proofsOK:null});

/* ---------------- schedule helpers ---------------- */
const ALLTASKS = []; const TBYID = {};
SCHED.days.forEach(d => d.tasks.forEach(t => { t.date = d.date; ALLTASKS.push(t); TBYID[t.id] = t; }));
SCHED.optional.forEach(t => { t.date = null; TBYID[t.id] = t; });
const DAYCAP = Object.fromEntries(SCHED.days.map(d => [d.date, d.cap]));
const effDate = t => S.moved[t.id] || t.date;
function tasksOn(date) {
  return Object.values(TBYID).filter(t => effDate(t) === date)
    .sort((a, b) => (a.date === date ? 0 : 1) - (b.date === date ? 0 : 1) || (a.start || '99').localeCompare(b.start || '99'));
}
const isDone = t => !!(S.tasks[t.id] && S.tasks[t.id].done);
const scheduled = () => Object.values(TBYID).filter(t => effDate(t));
function planPct() {
  const all = scheduled(); const tot = all.reduce((a, t) => a + t.hours, 0);
  const done = all.filter(isDone).reduce((a, t) => a + t.hours, 0);
  return {tot, done, pct: tot ? Math.round(done / tot * 1000) / 10 : 0};
}
function missedTasks() { const td = todayISO(); return scheduled().filter(t => effDate(t) < td && !isDone(t)); }

/* ---------------- chapter status ---------------- */
const hasContent = (cid, n) => !!(CONTENT[cid] && CONTENT[cid].chapters && CONTENT[cid].chapters[n]);
const bestQuiz = (cid, n) => Math.max(-1, ...chS(cid, n).attempts.filter(a => !a.practice).map(a => a.score));
const quizPassed = (cid, n) => bestQuiz(cid, n) >= 15;
function chapterProofs(cid, n) { const ch = CBY[cid].chapters.find(c => c.n === n); return (ch && ch.proofs) || []; }
function isMastered(cid, n) {
  const st = chS(cid, n); const good = st.assessments.filter(a => a.pct >= 95);
  return good.length >= 2 && good.some(a => a.timed) && (chapterProofs(cid, n).length === 0 || !!st.proofsOK);
}
function isUnlocked(cid, n) {
  if (n === 1) return true;
  const p = chS(cid, n - 1); return !!p.revised && quizPassed(cid, n - 1);
}
function masteryLevel(cid, n) {
  if (isMastered(cid, n)) return 5;
  const st = chS(cid, n); const b = bestQuiz(cid, n);
  if (b >= 18 || st.assessments.some(a => a.pct >= 90)) return 4;
  if (b >= 15) return 3;
  if (st.revised) return 2;
  return hasContent(cid, n) ? 1 : 0;
}
function chapterState(cid, n) {
  if (!isUnlocked(cid, n)) return ['Locked', ''];
  if (isMastered(cid, n)) return ['Mastered', 'good'];
  const st = chS(cid, n), p = quizPassed(cid, n);
  if (st.revised && p) return ['Revision completed · Passed', 'good'];
  if (p) return ['Passed', 'good'];
  if (st.attempts.some(a => !a.practice)) return ['Quiz completed — not passed', 'bad'];
  if (st.revised) return ['Revision completed', 'acc'];
  if (st.opened) return ['In revision', 'warn'];
  return ['Available', 'acc'];
}
function courseStats(cid) {
  const c = CBY[cid], chs = c.chapters; const n = chs.length || 1;
  const revised = chs.filter(ch => chS(cid, ch.n).revised).length;
  const passed = chs.filter(ch => quizPassed(cid, ch.n)).length;
  const mastered = chs.filter(ch => isMastered(cid, ch.n)).length;
  const ts = scheduled().filter(t => t.course === cid);
  const th = ts.reduce((a, t) => a + t.hours, 0), dh = ts.filter(isDone).reduce((a, t) => a + t.hours, 0);
  const att = chs.flatMap(ch => chS(cid, ch.n).attempts.filter(a => !a.practice));
  const avg = att.length ? Math.round(att.reduce((a, x) => a + x.score, 0) / att.length * 10) / 10 : null;
  const mocksTotal = (CONTENT[cid] && CONTENT[cid].mocks) ? Object.keys(CONTENT[cid].mocks).length : 0;
  const mocksDone = Object.keys(S.mocks).filter(k => k.startsWith(cid + ':mock') && S.mocks[k].pct != null).length;
  return {revised, passed, mastered, total: chs.length, planPct: th ? Math.round(dh / th * 100) : 0, th, dh, avg, mocksTotal, mocksDone,
          missed: missedTasks().filter(t => t.course === cid).reduce((a, t) => a + t.hours, 0)};
}

/* ---------------- markdown ---------------- */
function md(src) {
  if (!src) return '<p class="muted">Not written yet.</p>';
  if (!window.marked) return '<pre>' + esc(src) + '</pre>';
  const maths = [];
  let s = src.replace(/\$\$([\s\S]+?)\$\$/g, (m, x) => { maths.push([x, true]); return '@@M' + (maths.length - 1) + '@@'; })
             .replace(/(^|[^\\$])\$([^\n$]+?)\$/g, (m, p, x) => { maths.push([x, false]); return p + '@@M' + (maths.length - 1) + '@@'; });
  let h = window.marked.parse(s);
  h = h.replace(/@@M(\d+)@@/g, (m, i) => {
    const [x, disp] = maths[+i];
    if (window.katex) { try { return window.katex.renderToString(x, {displayMode: disp, throwOnError: false}); } catch (e) {} }
    return '<code>' + esc(x) + '</code>';
  });
  return h;
}

/* ---------------- shell ---------------- */
function nav(active) {
  const L = [['#/', 'Dashboard', 'dash'], ['#/calendar', 'Calendar', 'cal'], ['#/courses', 'Courses', 'courses'], ['#/exams', 'Exams', 'exams'], ['#/grades', 'Grades', 'grades'],
             ['#/progress', 'Weekly progress', 'prog'], ['#/mistakes', 'Mistake log', 'mist'], ['#/library', 'Documents', 'lib'], ['#/backup', 'Reminders', 'bak']];
  return `<div class="top"><div class="in"><span class="brand">🎓 Final Exam Prep</span><nav class="nav row">${L.map(([h, t, k]) => `<a href="${h}" class="${k === active ? 'on' : ''}">${t}</a>`).join('')}</nav></div></div>`;
}
function page(active, html) { (document.getElementById('root') || document.body).innerHTML = nav(active) + '<main>' + html + '</main>'; window.scrollTo(0, 0); }

/* ---------------- exams ---------------- */
function exams() { return COURSES.filter(c => c.exam).map(c => ({c, t: new Date(c.exam)})).sort((a, b) => a.t - b.t); }
function countdownStr(ms) {
  if (ms <= 0) return 'now';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
  return `${d}d ${h}h ${m}m`;
}

/* ---------------- task row ---------------- */
function taskRow(t, opts = {}) {
  const c = CBY[t.course]; const done = isDone(t); const moved = S.moved[t.id] && S.moved[t.id] !== t.date;
  const link = t.ch ? `#/course/${t.course}/ch/${t.ch}` : (t.mock ? `#/course/${t.course}/mock/${t.mock}` : `#/course/${t.course}`);
  return `<div class="task ${done ? 'done' : ''}">
    <label class="cb-label"><input type="checkbox" data-task="${t.id}" ${done ? 'checked' : ''}>COMPLETED</label>
    ${opts.noTime ? '' : `<div class="time">${t.start && !moved ? t.start + '–' + t.end : (moved ? 'moved' : '')}<br>${t.hours} h</div>`}
    <div style="flex:1;min-width:0">
      <div class="row" style="gap:6px"><span class="dot" style="background:${c.color}"></span><b class="small">${esc(c.short)}</b>
        <span class="pill">${t.kind}</span>${t.prio === 1 ? '<span class="pill warn">essential</span>' : ''}${moved ? `<span class="pill acc">rescheduled from ${fmtDate(t.date)}</span>` : ''}</div>
      <div class="t-title"><a href="${link}">${esc(t.title)}</a></div>
      ${t.detail ? `<div class="small muted">${esc(t.detail)}</div>` : ''}
      ${t.result ? `<div class="small"><span class="muted">Expected result:</span> ${esc(t.result)}</div>` : ''}
      ${done && S.tasks[t.id].date ? `<div class="tiny muted">Completed ${new Date(S.tasks[t.id].date).toLocaleString('en-GB')}</div>` : ''}
    </div></div>`;
}
function bindTasks(rerender) {
  document.querySelectorAll('input[data-task]').forEach(cb => cb.onchange = () => {
    const id = cb.dataset.task;
    if (cb.checked) S.tasks[id] = {done: true, date: nowStamp()}; else delete S.tasks[id];
    const d = effDate(TBYID[id]); if (!cb.checked && S.daysDone[d]) delete S.daysDone[d];
    save(); rerender();
  });
}
function dayPanel(date, rerender) {
  const ts = tasksOn(date);
  const h = ts.reduce((a, t) => a + t.hours, 0), dh = ts.filter(isDone).reduce((a, t) => a + t.hours, 0);
  const all = ts.length && ts.every(isDone);
  const courses = [...new Set(ts.map(t => CBY[t.course].short))];
  const out = ts.filter(t => !isDone(t));
  const ex = exams().filter(e => e.c.exam.slice(0, 10) === date);
  return `<div class="row between"><div><h2 style="margin:0">${fmtDate(date, {weekday:'long', day:'numeric', month:'long', year:'numeric'})}</h2>
      <div class="small muted">Planned ${h} h (max ${DAYCAP[date] ?? '—'} h) · Done ${dh} h · ${ts.length ? Math.round(ts.filter(isDone).length / ts.length * 100) : 0}% of tasks · Courses: ${courses.join(', ') || '—'}</div></div>
      ${S.daysDone[date] ? `<span class="pill good">✓ Day completed ${new Date(S.daysDone[date]).toLocaleDateString('en-GB')}</span>` : ''}</div>
    ${ex.map(e => `<div class="flag bad"><b>EXAM:</b> ${esc(e.c.name)} at ${e.c.exam.slice(11)}</div>`).join('')}
    ${eventsOn(date).map(e => `<div class="flag warn"><b>ASSESSMENT:</b> ${esc(e.label)}</div>`).join('')}
    <div class="bar good" style="margin:10px 0"><i style="width:${h ? dh / h * 100 : 0}%"></i></div>
    ${ts.length ? ts.map(t => taskRow(t)).join('') : '<p class="muted">No study tasks planned for this day.</p>'}
    ${ts.length ? `<div class="row" style="margin-top:12px"><button class="primary big" id="dayDone" ${all && !S.daysDone[date] ? '' : 'disabled'}>MARK TODAY'S REVISION AS COMPLETED</button>
      ${!all ? `<span class="small muted">Outstanding: ${out.length} task(s) — ${out.map(t => esc(CBY[t.course].short)).join(', ')}</span>` : ''}</div>` : ''}`;
}
function bindDay(date, rerender) {
  bindTasks(rerender);
  const b = $('#dayDone'); if (b) b.onclick = () => { S.daysDone[date] = nowStamp(); save(); toast('Day marked as completed 🎉'); rerender(); };
}

/* ================= VIEWS ================= */
function vDashboard() {
  const p = planPct(), now = new Date(), ex = exams(), first = ex[0], next = ex.find(e => e.t > now) || first;
  const td = todayISO(), start = SCHED.days[0].date, showDate = td < start ? start : td;
  const daysLeft = Math.ceil((new Date(first.c.exam) - now) / 864e5);
  const allCh = COURSES.flatMap(c => c.chapters.map(ch => [c.id, ch.n]));
  const passed = allCh.filter(([c, n]) => quizPassed(c, n)).length, revised = allCh.filter(([c, n]) => chS(c, n).revised).length;
  const missed = missedTasks();
  const attention = COURSES.map(c => ({c, s: courseStats(c.id)})).filter(x => x.s.missed > 0).sort((a, b) => b.s.missed - a.s.missed);
  const weakCh = allCh.filter(([c, n]) => chS(c, n).attempts.some(a => !a.practice) && !quizPassed(c, n));
  const html = `
  <div class="hero">
    <div class="card"><div class="small muted" style="font-weight:600">WHERE I AM</div>
      <div class="row" style="margin-top:8px;gap:16px"><div class="ring" style="--p:${p.pct}"><div>${Math.round(p.pct)}%</div></div>
      <div><div class="small">${p.done} / ${p.tot} h of the plan done</div><div class="small">${revised}/${allCh.length} chapters revised</div><div class="small">${passed}/${allCh.length} quizzes passed</div>
      ${missed.length ? `<div class="small" style="color:var(--bad)">${missed.length} task(s) overdue</div>` : '<div class="small" style="color:var(--good)">On track</div>'}</div></div></div>
    <div class="card"><div class="small muted" style="font-weight:600">FIRST EXAM</div>
      <div class="kpi" style="margin-top:8px">${Math.max(0, daysLeft)}<small>days</small></div>
      <div class="small">${esc(first.c.name)} — ${fmtDate(first.c.exam.slice(0, 10), {weekday:'long', day:'numeric', month:'long'})} ${first.c.exam.slice(11)}</div>
      <div class="small muted" style="margin-top:8px">Next exam: <b>${esc(next.c.short)}</b> in <span id="cd" class="timer" style="font-size:14px">${countdownStr(next.t - now)}</span></div></div>
    <div class="card"><div class="row between"><div class="small muted" style="font-weight:600">TODAY — ${fmtDate(showDate, {weekday:'long', day:'numeric', month:'long'})}</div><a class="small" href="#/day/${showDate}">open day →</a></div>
      <div id="today">${dayPanelCompact(showDate)}</div></div>
  </div>
  ${gradesCard()}
  ${eventsCard()}
  ${missed.length ? `<div class="flag bad" style="margin-top:14px"><b>You are behind on ${missed.length} task(s) (${missed.reduce((a, t) => a + t.hours, 0)} h).</b> ${attention.map(x => esc(x.c.short) + ' ' + x.s.missed + ' h').join(' · ')} — <a href="#/progress">reschedule them within your daily limits →</a></div>` : ''}
  <h2>My courses</h2>
  ${groupedCards()}
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h3 style="margin-top:0">Exam timetable — January 2027</h3>${examTable()}</div>
    <div class="card"><h3 style="margin-top:0">Needs attention</h3>
      ${weakCh.length ? '<div class="small"><b>Quizzes not passed:</b> ' + weakCh.map(([c, n]) => `<a href="#/course/${c}/ch/${n}">${esc(CBY[c].short)} ch.${n}</a>`).join(', ') + '</div>' : '<div class="small muted">No failed quizzes.</div>'}
      ${COURSES.filter(c => c.missing).map(c => `<div class="flag">${esc(c.short)}: ${esc(c.missing)}</div>`).join('')}
      ${COURSES.filter(c => c.generated).map(c => `<div class="flag info">${esc(c.short)}: ${esc(c.generated)}</div>`).join('')}
      <div class="small"><b>Upcoming mocks:</b> ${scheduled().filter(t => t.kind === 'mock' && !isDone(t) && effDate(t) >= td).sort((a, b) => effDate(a).localeCompare(effDate(b))).slice(0, 5).map(t => `${fmtDate(effDate(t))} — ${esc(CBY[t.course].short)} mock ${t.mock || ''}`).join('<br>') || '—'}</div>
    </div>
  </div>
  <h2>Calendar</h2><div class="card">${calendarHTML(showDate)}</div>`;
  page('dash', html);
  bindTasks(vDashboard);
  bindCal();
  const cd = $('#cd'); if (cd) { clearInterval(window._cdi); window._cdi = setInterval(() => { if (!document.body.contains(cd)) return clearInterval(window._cdi); cd.textContent = countdownStr(next.t - new Date()); }, 30000); }
}
function dayPanelCompact(date) {
  const ts = tasksOn(date);
  if (!ts.length) return '<p class="muted small">Nothing planned today.</p>';
  const h = ts.reduce((a, t) => a + t.hours, 0), dh = ts.filter(isDone).reduce((a, t) => a + t.hours, 0);
  return `<div class="bar good" style="margin:8px 0"><i style="width:${dh / h * 100}%"></i></div><div class="small muted">${dh} / ${h} h done</div>` +
    ts.map(t => `<div class="task ${isDone(t) ? 'done' : ''}" style="padding:7px 0"><input type="checkbox" data-task="${t.id}" ${isDone(t) ? 'checked' : ''} title="COMPLETED">
      <div><span class="dot" style="background:${CBY[t.course].color}"></span> <span class="tiny muted">${t.start || ''} · ${t.hours}h</span><div class="small t-title"><a href="${t.ch ? `#/course/${t.course}/ch/${t.ch}` : (t.mock ? `#/course/${t.course}/mock/${t.mock}` : `#/course/${t.course}`)}">${esc(CBY[t.course].short)} — ${esc(t.title)}</a></div></div></div>`).join('');
}
function courseCard(c) {
  const s = courseStats(c.id);
  return `<div class="card course-card" style="--c:${c.color}" onclick="location.hash='#/course/${c.id}'">
    <div class="row between"><b>${esc(c.short)}</b><span class="pill ${c.exam ? '' : 'warn'}">${c.exam ? fmtDate(c.exam.slice(0, 10), {day:'numeric', month:'short'}) + ' ' + c.exam.slice(11) : 'oral — date TBC'}</span></div>
    <div class="tiny muted">${esc(c.name)} · ${esc(c.code)}</div>
    ${c.missing ? '<div class="pill warn" style="margin-top:8px">materials missing</div>' : `
    <div class="small" style="margin-top:8px">Plan ${s.planPct}%</div><div class="bar"><i style="width:${s.planPct}%;background:${c.color}"></i></div>
    <div class="row tiny muted" style="margin-top:8px;gap:12px"><span>📖 ${s.revised}/${s.total} revised</span><span>✅ ${s.passed}/${s.total} passed</span><span>⭐ ${s.mastered}/${s.total} mastered</span>${s.avg != null ? `<span>Ø quiz ${s.avg}/20</span>` : ''}</div>`}
    ${s.missed ? `<div class="tiny" style="color:var(--bad);margin-top:4px">${s.missed} h behind schedule</div>` : ''}</div>`;
}
function examTable() {
  return `<table class="tbl">${exams().map(e => `<tr><td>${fmtDate(e.c.exam.slice(0, 10))}</td><td class="small">${e.c.exam.slice(11)}</td><td><span class="dot" style="background:${e.c.color}"></span> <a href="#/course/${e.c.id}">${esc(e.c.name)}</a></td></tr>`).join('')}
    ${COURSES.filter(c => !c.exam).map(c => `<tr><td>TBC</td><td></td><td><span class="dot" style="background:${c.color}"></span> <a href="#/course/${c.id}">${esc(c.name)}</a> <span class="tiny muted">${esc(c.examNote || '')}</span></td></tr>`).join('')}</table>`;
}

/* ---------------- calendar ---------------- */
let calSel = null;
function calendarHTML(sel) {
  calSel = calSel || sel;
  const months = [[2026, 11], [2027, 0]];
  const exDays = {}; exams().forEach(e => { (exDays[e.c.exam.slice(0, 10)] ||= []).push(e.c.short); });
  const td = todayISO();
  let h = '<div class="row small muted" style="margin-bottom:8px;gap:12px">' + COURSES.map(c => `<span><span class="dot" style="background:${c.color}"></span> ${esc(c.short)}</span>`).join('') + '</div>';
  h += '<div class="grid g2">';
  for (const [y, m] of months) {
    const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate(), off = (first.getDay() + 6) % 7;
    h += `<div><h3 style="margin-top:0">${first.toLocaleDateString('en-GB', {month:'long', year:'numeric'})}</h3><div class="cal">` + ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x => `<div class="hd">${x}</div>`).join('');
    for (let i = 0; i < off; i++) h += '<div class="d empty"></div>';
    for (let d = 1; d <= days; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const ts = tasksOn(iso); const hrs = ts.reduce((a, t) => a + t.hours, 0);
      const cs = [...new Set(ts.map(t => t.course))];
      const done = ts.length && ts.every(isDone), part = ts.some(isDone), late = ts.length && !done && iso < td;
      h += `<div class="d ${iso === td ? 'today' : ''} ${iso === calSel ? 'sel' : ''} ${exDays[iso] ? 'exam' : ''} ${eventsOn(iso).length ? 'event' : ''}" data-day="${iso}">
        <span class="n">${d}</span>${hrs ? `<span class="h">${hrs}h</span>` : ''}
        <div class="dots">${cs.map(c => `<span class="dot" title="${esc(CBY[c].short)}" style="background:${CBY[c].color}"></span>`).join('')}</div>
        ${exDays[iso] ? `<div class="ex">EXAM: ${exDays[iso].join(', ')}</div>` : ''}
        ${eventsOn(iso).length ? `<div class="ex evx">${eventsOn(iso).map(e => esc(e.label)).join(', ')}</div>` : ''}
        ${ts.length ? `<span class="st" style="color:${done ? 'var(--good)' : late ? 'var(--bad)' : 'var(--muted)'}">${done ? '✓' : late ? '!' : part ? '◐' : ''}</span>` : ''}</div>`;
    }
    h += '</div></div>';
  }
  h += '</div><div id="calday" class="card" style="margin-top:14px">' + dayPanel(calSel) + '</div>';
  return h;
}
function bindCal() {
  document.querySelectorAll('.cal .d[data-day]').forEach(el => el.onclick = () => {
    calSel = el.dataset.day; document.querySelectorAll('.cal .d').forEach(x => x.classList.toggle('sel', x.dataset.day === calSel));
    $('#calday').innerHTML = dayPanel(calSel); bindDay(calSel, () => route());
  });
  bindDay(calSel, () => route());
}
function vCalendar() {
  const td = todayISO();
  page('cal', `<h1>Six-week revision calendar</h1><p class="muted small">Click a day to see its tasks. ✓ = day finished, ◐ = partly done, ! = tasks overdue. Red border = exam day. Breaks (15 min between sessions, lunch 12:30–13:30) are not counted as study time.</p>
    <div class="card">${calendarHTML(td < SCHED.days[0].date ? SCHED.days[0].date : td)}</div>
    <h2>Week-by-week overview</h2><div class="card scroll-x">${weekOverview()}</div>
    ${SCHED.optional.length ? `<h2>If time allows (not scheduled)</h2><div class="card">${SCHED.optional.filter(t => !effDate(t)).map(t => taskRow(t, {noTime: true})).join('') || '<p class="muted">All optional tasks have been scheduled.</p>'}</div>` : ''}`);
  bindCal(); bindTasks(vCalendar);
}
function weeks() {
  const ws = []; let cur = null;
  SCHED.days.forEach(d => { const dt = new Date(d.date + 'T12:00'); const dow = (dt.getDay() + 6) % 7;
    if (!cur || dow === 0) { cur = {start: d.date, days: []}; ws.push(cur); } cur.days.push(d.date); });
  return ws;
}
function weekOverview() {
  return `<table class="tbl"><tr><th>Week</th>${COURSES.map(c => `<th title="${esc(c.name)}"><span class="dot" style="background:${c.color}"></span> ${esc(c.short)}</th>`).join('')}<th>Total</th></tr>` +
    weeks().map((w, i) => { const ts = w.days.flatMap(tasksOn);
      return `<tr><td class="small"><b>W${i + 1}</b> ${fmtDate(w.days[0], {day:'numeric', month:'short'})}–${fmtDate(w.days[w.days.length - 1], {day:'numeric', month:'short'})}</td>` +
        COURSES.map(c => { const h = ts.filter(t => t.course === c.id).reduce((a, t) => a + t.hours, 0); return `<td class="small">${h || ''}</td>`; }).join('') +
        `<td class="small"><b>${ts.reduce((a, t) => a + t.hours, 0)} h</b></td></tr>`; }).join('') + '</table>';
}
function vDay(date) { page('cal', `<p><a href="#/calendar">← calendar</a></p><div class="card">${dayPanel(date)}</div>`); bindDay(date, () => vDay(date)); }

/* ---------------- progress / catch-up ---------------- */
function vProgress() {
  const td = todayISO();
  const rows = weeks().map((w, i) => {
    const ts = w.days.flatMap(tasksOn);
    const per = COURSES.map(c => {
      const ct = ts.filter(t => t.course === c.id); if (!ct.length) return null;
      const planned = ct.reduce((a, t) => a + t.hours, 0), done = ct.filter(isDone).reduce((a, t) => a + t.hours, 0);
      const missed = ct.filter(t => !isDone(t) && effDate(t) < td).reduce((a, t) => a + t.hours, 0);
      const att = c.chapters.flatMap(ch => chS(c.id, ch.n).attempts.filter(a => !a.practice && w.days.includes(a.date.slice(0, 10))));
      const passedW = c.chapters.filter(ch => chS(c.id, ch.n).attempts.some(a => !a.practice && a.score >= 15 && w.days.includes(a.date.slice(0, 10)))).length;
      const revW = c.chapters.filter(ch => { const r = chS(c.id, ch.n).revised; return r && w.days.includes(r.slice(0, 10)); }).length;
      const weak = [...new Set((S.mistakes[c.id] || []).filter(m => !m.resolved && w.days.includes(m.date.slice(0, 10))).map(m => m.topic))].slice(0, 3);
      return `<tr><td><span class="dot" style="background:${c.color}"></span> ${esc(c.short)}</td><td>${ct.length}</td><td>${ct.filter(isDone).length}</td><td style="color:${missed ? 'var(--bad)' : ''}">${ct.filter(t => !isDone(t) && effDate(t) < td).length}</td>
        <td>${revW}</td><td>${passedW}</td><td>${att.length ? (att.reduce((a, x) => a + x.score, 0) / att.length).toFixed(1) : '—'}</td>
        <td>${c.chapters.length - c.chapters.filter(ch => chS(c.id, ch.n).revised).length}</td><td class="tiny">${weak.map(esc).join('; ') || '—'}</td><td>${done}/${planned} h</td></tr>`;
    }).filter(Boolean).join('');
    const planned = ts.reduce((a, t) => a + t.hours, 0), done = ts.filter(isDone).reduce((a, t) => a + t.hours, 0);
    return `<div class="card" style="margin-bottom:12px"><div class="row between"><h3 style="margin:0">Week ${i + 1} — ${fmtDate(w.days[0])} to ${fmtDate(w.days[w.days.length - 1])}</h3><span class="pill ${done >= planned ? 'good' : ''}">${planned ? Math.round(done / planned * 100) : 0}% complete · ${done}/${planned} h</span></div>
      <div class="scroll-x"><table class="tbl" style="margin-top:8px"><tr><th>Course</th><th>Planned</th><th>Done</th><th>Missed</th><th>Ch. revised</th><th>Quizzes passed</th><th>Avg quiz</th><th>Ch. remaining</th><th>Weak topics</th><th>Hours</th></tr>${per}</table></div></div>`;
  }).join('');
  const missed = missedTasks();
  page('prog', `<h1>Weekly progress</h1>
    <div class="card"><h3 style="margin-top:0">Catch-up planner</h3>
    ${missed.length ? `<p>You have <b>${missed.length}</b> overdue task(s) (${missed.reduce((a, t) => a + t.hours, 0)} h): ${[...new Set(missed.map(t => CBY[t.course].short))].join(', ')}.</p>
      <p class="small muted">The planner moves overdue tasks into free capacity on future days, never above your daily maximum (3 h until 18 Dec, 6 h 19–25 Dec, 5 h 26 Dec–2 Jan, 8 h 3–10 Jan), always before that course's exam, essential tasks first. Tasks that cannot fit are listed so you can decide.</p>
      <button class="primary" id="resched">Reschedule overdue tasks</button>` : '<p class="muted">Nothing overdue — you are on schedule.</p>'}
    <div id="reschedOut"></div></div><h2>Week by week</h2>${rows}`);
  const b = $('#resched'); if (b) b.onclick = () => {
    const res = reschedule(); save();
    $('#reschedOut').innerHTML = `<div class="flag info">Moved ${res.moved.length} task(s).${res.failed.length ? ` <b>${res.failed.length} could not fit</b> without exceeding your daily limits: ${res.failed.map(t => esc(CBY[t.course].short + ' — ' + t.title)).join('; ')}. Consider skipping lower-priority study blocks for chapters you already passed.` : ''}</div>`;
  };
}
function reschedule() {
  const td = todayISO(); const missed = missedTasks().sort((a, b) => (a.prio - b.prio) || (CBY[a.course].exam || 'z').localeCompare(CBY[b.course].exam || 'z'));
  const load = d => tasksOn(d).reduce((a, t) => a + t.hours, 0);
  const future = SCHED.days.map(d => d.date).filter(d => d >= td);
  const moved = [], failed = [];
  for (const t of missed) {
    const exam = (CBY[t.course].exam || '2027-01-16').slice(0, 10);
    const day = future.find(d => d < exam && load(d) + t.hours <= DAYCAP[d] + 1e-9);
    if (day) { S.moved[t.id] = day; moved.push(t); } else failed.push(t);
  }
  return {moved, failed};
}

/* ---------------- courses ---------------- */
const GROUPS = [['Maths', '📐'], ['Data', '💻'], ['Business', '💼'], ['Humanities', '📚']];
const byExam = (a, b) => (a.exam || '9').localeCompare(b.exam || '9');
function groupedCards() {
  return GROUPS.map(([g, ic]) => { const cs = COURSES.filter(c => (c.group || 'Other') === g).sort(byExam); if (!cs.length) return '';
    return `<h3 class="grp">${ic} ${g} <span class="tiny muted">${cs.length} course${cs.length > 1 ? 's' : ''}</span></h3><div class="grid g3">${cs.map(courseCard).join('')}</div>`; }).join('');
}
function vCourses() {
  page('courses', `<h1>Courses</h1><p class="muted small">Grouped like your school folder: Maths · Data · Business · Humanities. Each course has the same sections: <b>Course</b> · <b>Exercises / TD</b> · <b>Mocks</b>${''} · <b>Flashcards</b> (business) · <b>Progress</b>.</p>${groupedCards()}`);
}
const isBiz = c => c.group === 'Business' || c.type === 'business';
function courseSections(c) {
  const t = [['course', '📘 Course'], ['exercises', c.type === 'math' ? '✏️ Exercises / TD' : '✏️ Exercises & quizzes'], ['mocks', '🧪 Mocks']];
  if (isBiz(c)) t.push(['flashcards', '🃏 Flashcards']);
  t.push(['progress', '📈 Progress']);
  return t;
}
function vCourse(cid, sec) {
  if (cid === 'other') return vExams();
  const c = CBY[cid]; if (!c) return vDashboard();
  const s = courseStats(cid), K = CONTENT[cid] || {};
  const secs = courseSections(c); sec = secs.some(x => x[0] === sec) ? sec : 'course';
  const mocks = K.mocks ? Object.keys(K.mocks).sort() : [];
  const mist = (S.mistakes[cid] || []).filter(m => !m.resolved);
  const isMath = c.type === 'math';
  const scorePill = r => r && r.pct != null ? `<span class="pill ${r.pct >= 95 ? 'good' : r.pct >= 70 ? 'acc' : 'bad'}">${r.pct}%</span>` : '<span class="pill">not done</span>';
  let body = '';
  if (sec === 'course') {
    const chapters = c.chapters.map(ch => {
      const [label, cls] = chapterState(cid, ch.n), un = isUnlocked(cid, ch.n), st = chS(cid, ch.n), lvl = masteryLevel(cid, ch.n);
      return `<div class="chap ${un ? '' : 'locked'}"><div class="num" style="color:${c.color}">${ch.n}</div>
        <div class="main"><div class="t-title">${un ? `<a href="#/course/${cid}/ch/${ch.n}">${esc(ch.title)}</a>` : esc(ch.title) + ' 🔒'}</div>
          <div class="tiny muted">${esc(ch.src)}${ch.proofs ? ' · <b>Required proofs:</b> ' + ch.proofs.map(esc).join(', ') : ''}</div>
          <div class="row" style="gap:6px;margin-top:4px"><span class="pill ${cls}">${label}</span>
            ${st.revised ? '<span class="pill good">📖 revised</span>' : ''}<span class="pill">Level ${lvl}/5</span>${hasContent(cid, ch.n) ? '' : '<span class="pill warn">content not generated yet</span>'}</div></div></div>`;
    }).join('');
    body = `${K.overview ? `<div class="card md">${md(K.overview)}</div>` : ''}
      <div class="grid g2" style="margin-top:12px;align-items:start">
        <div><h2>Chapters ${isMath ? '/ classes' : ''}</h2><p class="small muted">Open a chapter for its notes, summary${isBiz(c) ? '' : ', flashcards'} and the “I have finished revising” box. A chapter unlocks when the previous one is revised AND its 20-question test is passed (≥15/20).</p>${chapters || '<p class="muted">No chapters available.</p>'}</div>
        <div><h2>Whole-course documents</h2><div class="card">
          ${K.complete ? `<div class="task"><div>📘 <a href="#/course/${cid}/full">Complete Things-to-Know (all chapters)</a></div></div>` : ''}
          ${K.final ? `<div class="task"><div>📝 <a href="#/course/${cid}/final">Final revision sheet</a></div></div>` : ''}
          ${K.proofs ? `<div class="task"><div>✍️ <a href="#/course/${cid}/proofs">REQUIRED PROOFS — MUST KNOW FOR THE EXAM</a></div></div>` : ''}
          ${!K.complete && !K.final ? '<p class="muted small">Not generated yet.</p>' : ''}</div></div></div>`;
  }
  if (sec === 'exercises') {
    const rows = c.chapters.map(ch => {
      const un = isUnlocked(cid, ch.n), b = bestQuiz(cid, ch.n), KC = (K.chapters || {})[ch.n] || {};
      const nm = (S.mistakes[cid] || []).filter(m => !m.resolved && m.ch === ch.n).length;
      return `<div class="chap ${un ? '' : 'locked'}"><div class="num" style="color:${c.color}">${ch.n}</div><div class="main">
        <div class="t-title">${esc(ch.title)}${un ? '' : ' 🔒'}</div>
        <div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap">
          ${(KC.quiz || []).length ? (un ? `<a class="btnlink primary" href="#/quiz/${cid}/${ch.n}">TEST MY KNOWLEDGE (20 ${isMath ? 'exercises' : 'questions'})</a>` : '<span class="pill">quiz locked</span>') : '<span class="pill warn">quiz not generated</span>'}
          ${b >= 0 ? `<span class="pill ${b >= 15 ? 'good' : 'bad'}">best ${b}/20</span>` : ''}
          ${isMath && KC.mock ? (un ? `<a class="btnlink" href="#/course/${cid}/ch/${ch.n}/mock">✏️ TD exercises + solutions</a>` : '<span class="pill">TD locked</span>') : ''}
          ${ch.proofs && K.proofs ? `<a class="btnlink" href="#/course/${cid}/proofs">✍️ required proof</a>` : ''}
          ${nm ? `<a class="btnlink" href="#/quiz/${cid}/${ch.n}/practice">🎯 practise my ${nm} mistake(s)</a>` : ''}
        </div></div></div>`;
    }).join('');
    body = `<p class="small muted">${isMath ? 'For each chapter: the 20-exercise knowledge check (written answers, self-marked) and the TD exercise bank from your sheets with step-by-step solutions.' : 'For each chapter: the 20-question TEST MY KNOWLEDGE quiz (a new draw each attempt) and targeted practice on your mistakes.'} Pass mark 15/20.</p>${rows}`;
  }
  if (sec === 'mocks') {
    const chm = isMath ? '' : c.chapters.filter(ch => ((K.chapters || {})[ch.n] || {}).mock).map(ch => `<div class="task"><div style="flex:1">📄 ${isUnlocked(cid, ch.n) ? `<a href="#/course/${cid}/ch/${ch.n}/mock">Ch.${ch.n} — ${esc(ch.title)}</a>` : `Ch.${ch.n} — ${esc(ch.title)} 🔒`}</div>${scorePill(S.mocks[cid + ':ch' + ch.n])}</div>`).join('');
    body = `<div class="grid g2" style="align-items:start">
      <div><h2>General mock exams</h2><p class="small muted">Do them timed, without notes; the answer key opens only after you confirm you have finished.</p><div class="card">
        ${mocks.map(m => `<div class="task"><div style="flex:1">🧪 <a href="#/course/${cid}/mock/${m}">${esc(K.mocks[m].title)}</a></div>${scorePill(S.mocks[cid + ':mock' + m])}</div>`).join('') || '<p class="muted small">Not generated yet.</p>'}</div></div>
      <div><h2>${isMath ? 'TD exercise banks' : 'Chapter mock exams'}</h2><div class="card">${isMath ? `<p class="small">The TD banks (exercises from your sheets, one per chapter) are in <a href="#/course/${cid}/s/exercises">Exercises / TD</a>.</p>` : (chm || '<p class="muted small">Not generated yet.</p>')}</div></div></div>`;
  }
  if (sec === 'flashcards') {
    const all = c.chapters.flatMap(ch => (((K.chapters || {})[ch.n] || {}).flashcards || []).map(x => ({...x, q: `**Ch.${ch.n}** · ${x.q}`})));
    body = `<p class="small muted">${all.length} flashcards from all ${c.chapters.length} chapters. Use <b>Shuffle / study mode</b> to test yourself (cards you miss come back at the end), or browse the list.</p>` + flashHTML(cid, 0, all);
  }
  if (sec === 'progress') {
    body = `<div class="grid g2" style="align-items:start"><div><h2>Exam-readiness checklist</h2><div class="card small">${readiness(cid)}</div></div>
      <div><h2>Mistake log (${mist.length} open)</h2><div class="card small">${mist.slice(0, 12).map(m => `<div class="task"><div><b>${esc(m.where)}</b> · ${esc(m.topic)}<div class="muted">${esc((m.q || '').slice(0, 140))}</div></div></div>`).join('') || '<span class="muted">No open mistakes.</span>'}
        ${mist.length ? `<p><a href="#/mistakes/${cid}">Open full mistake log →</a></p>` : ''}</div></div></div>`;
  }
  page('courses', `<p><a href="#/courses">← all courses</a> <span class="tiny muted">· ${esc(c.group || '')}</span></p>
    <div class="row between"><div><h1 style="margin-bottom:2px"><span class="dot" style="background:${c.color};width:14px;height:14px"></span> ${esc(c.name)}</h1>
      <div class="muted small">${esc(c.code)} · Exam: ${c.exam ? fmtDate(c.exam.slice(0, 10), {weekday:'long', day:'numeric', month:'long'}) + ' at ' + c.exam.slice(11) : esc(c.examNote || 'TBC')}</div></div>
      <div class="row"><span class="pill acc">Plan ${s.planPct}%</span><span class="pill">${s.revised}/${s.total} revised</span><span class="pill">${s.passed}/${s.total} passed</span><span class="pill">${s.mastered}/${s.total} mastered</span><span class="pill">mocks ${s.mocksDone}/${s.mocksTotal}</span></div></div>
    ${c.missing ? `<div class="flag bad">${esc(c.missing)}</div>` : ''}${c.generated ? `<div class="flag info">${esc(c.generated)}</div>` : ''}
    <div class="tabs sectabs">${secs.map(([k, t]) => `<a href="#/course/${cid}/s/${k}" class="${k === sec ? 'on' : ''}">${t}</a>`).join('')}</div>
    ${body}`);
  if (sec === 'flashcards') bindFlash();
}
function readiness(cid) {
  const c = CBY[cid], K = CONTENT[cid] || {};
  const items = [];
  c.chapters.forEach(ch => {
    items.push([`Ch.${ch.n} revised`, !!chS(cid, ch.n).revised]);
    items.push([`Ch.${ch.n} quiz passed (≥15/20)`, quizPassed(cid, ch.n)]);
    if (ch.proofs) items.push([`Ch.${ch.n} required proofs reproduced alone`, !!chS(cid, ch.n).proofsOK]);
  });
  Object.keys(K.mocks || {}).forEach(m => items.push([`${K.mocks[m].title} completed`, S.mocks[cid + ':mock' + m] && S.mocks[cid + ':mock' + m].pct != null]));
  items.push(['All mistakes in the log resolved', !(S.mistakes[cid] || []).some(m => !m.resolved)]);
  items.push(['Every chapter mastered (≥95% twice, one timed)', c.chapters.length > 0 && c.chapters.every(ch => isMastered(cid, ch.n))]);
  const ok = items.filter(x => x[1]).length;
  return `<div class="row between"><b>${ok}/${items.length} done</b><span class="pill ${ok === items.length ? 'good' : 'warn'}">${ok === items.length ? 'EXAM READY' : 'not exam-ready yet'}</span></div>
    <div style="max-height:280px;overflow:auto;margin-top:8px">${items.map(([t, v]) => `<div>${v ? '✅' : '⬜'} ${esc(t)}</div>`).join('')}</div>`;
}

/* ---------------- chapter ---------------- */
function vChapter(cid, n, tab) {
  const c = CBY[cid], ch = c && c.chapters.find(x => x.n === n); if (!ch) return vCourse(cid);
  if (!isUnlocked(cid, n)) { page('courses', `<p><a href="#/course/${cid}">← ${esc(c.short)}</a></p><div class="card"><h2>🔒 Chapter ${n} is locked</h2><p>Finish revising chapter ${n - 1} (tick “I have finished revising this chapter”) and pass its 20-question test with at least 15/20.</p><a href="#/course/${cid}/ch/${n - 1}">Go to chapter ${n - 1} →</a></div>`); return; }
  const st = chS(cid, n); if (!st.opened) { st.opened = nowStamp(); save(); }
  const K = (CONTENT[cid] && CONTENT[cid].chapters[n]) || {};
  const isMath = c.type === 'math';
  const tabs = [['notes', 'Things to Know'], ['summary', 'Summary'], ['flashcards', 'Flashcards'], ['mock', isMath ? 'TD exercises' : 'Chapter mock'], ['mastery', 'Progress & mastery']];
  tab = tab || 'notes';
  let body = '';
  if (tab === 'notes') body = `<div class="card md">${md(K.notes)}</div>`;
  if (tab === 'summary') body = `<div class="card md">${md(K.summary)}</div>`;
  if (tab === 'flashcards') body = flashHTML(cid, n, K.flashcards || []);
  if (tab === 'mock') body = mockHTML(cid, 'ch' + n, K.mock, K.mockSol, isMath ? 'TD exercise bank' : 'Chapter mock exam');
  if (tab === 'mastery') body = masteryHTML(cid, n);
  const [label, cls] = chapterState(cid, n);
  page('courses', `<p><a href="#/course/${cid}">← ${esc(c.name)}</a></p>
    <div class="row between"><div><div class="small muted">${isMath ? 'Class / chapter' : 'Chapter'} ${n} of ${c.chapters.length} · Source: ${esc(ch.src)}</div><h1 style="margin:2px 0">${esc(ch.title)}</h1></div><span class="pill ${cls}">${label}</span></div>
    <div class="card row between" style="margin-top:10px">
      <label class="row" style="font-weight:700"><input type="checkbox" id="revised" style="width:20px;height:20px;accent-color:var(--good)" ${st.revised ? 'checked' : ''}> I HAVE FINISHED REVISING THIS CHAPTER</label>
      ${st.revised ? `<span class="small muted">Revision completed ${new Date(st.revised).toLocaleDateString('en-GB')}</span>` : ''}
      <button class="primary big" id="testBtn" ${(K.quiz || []).length ? '' : 'disabled title="Quiz not generated yet"'}>TEST MY KNOWLEDGE</button>
    </div>
    <div class="tabs">${tabs.map(([k, t]) => `<a href="#/course/${cid}/ch/${n}/${k}" class="${k === tab ? 'on' : ''}">${t}</a>`).join('')}</div>
    ${body}
    <div class="row between" style="margin-top:18px">${n > 1 ? `<a href="#/course/${cid}/ch/${n - 1}">← Chapter ${n - 1}</a>` : '<span></span>'}${n < c.chapters.length ? (isUnlocked(cid, n + 1) ? `<a href="#/course/${cid}/ch/${n + 1}">Chapter ${n + 1} →</a>` : `<span class="muted small">Chapter ${n + 1} 🔒 — revise + pass this quiz to unlock</span>`) : '<span></span>'}</div>`);
  $('#revised').onchange = e => { st.revised = e.target.checked ? nowStamp() : null; save(); vChapter(cid, n, tab); };
  $('#testBtn').onclick = () => { location.hash = `#/quiz/${cid}/${n}`; };
  bindFlash(); bindMock(cid, 'ch' + n, () => vChapter(cid, n, tab)); bindMastery(cid, n, () => vChapter(cid, n, 'mastery'));
}
function flashHTML(cid, n, cards) {
  if (!cards.length) return '<div class="card muted">Flashcards not generated yet.</div>';
  return `<div class="row between"><span class="small muted">${cards.length} cards · click a card to reveal the answer</span><button id="fcShuffle" class="ghost">Shuffle / study mode</button></div>
    <div id="fcStudy" class="hide"></div>
    <div id="fcList">${cards.map((c, i) => `<div class="card" style="margin-top:8px"><div class="t-title md">${md(c.q)}</div><details><summary class="small" style="cursor:pointer;color:var(--accent)">Show answer</summary><div class="md" style="margin-top:6px">${md(c.a)}</div></details></div>`).join('')}</div>
    <script type="application/json" id="fcData">${JSON.stringify(cards).replace(/</g, '\\u003c')}</script>`;
}
function bindFlash() {
  const b = $('#fcShuffle'); if (!b) return;
  b.onclick = () => {
    const cards = JSON.parse($('#fcData').textContent).sort(() => Math.random() - .5); let i = 0, show = false, known = 0;
    $('#fcList').classList.add('hide'); const box = $('#fcStudy'); box.classList.remove('hide');
    const draw = () => {
      if (i >= cards.length) { box.innerHTML = `<div class="card fc"><div><div class="score">${known}/${cards.length}</div>known on first try<br><br><button id="fcAgain">Again</button></div></div>`; $('#fcAgain').onclick = b.onclick; return; }
      box.innerHTML = `<div class="small muted">Card ${i + 1}/${cards.length}</div><div class="card fc md" id="fcCard">${md(show ? cards[i].a : cards[i].q)}</div>
        <div class="row" style="justify-content:center;margin-top:10px">${show ? '<button id="fcNo">✗ Did not know</button><button class="good" id="fcYes">✓ Knew it</button>' : '<button class="primary" id="fcFlip">Reveal answer</button>'}</div>`;
      const f = () => { show = true; draw(); };
      $('#fcCard').onclick = f; if ($('#fcFlip')) $('#fcFlip').onclick = f;
      if ($('#fcYes')) { $('#fcYes').onclick = () => { known++; i++; show = false; draw(); }; $('#fcNo').onclick = () => { cards.push(cards[i]); i++; show = false; draw(); }; }
    };
    draw();
  };
}
function mockHTML(cid, key, exam, sol, label) {
  if (!exam) return `<div class="card muted">${label} not generated yet.</div>`;
  const r = S.mocks[cid + ':' + key] || {};
  return `<div class="card"><div class="row between"><b>${label}</b><div class="row"><span class="timer" id="mTimer"></span><button id="mStart">Start timer</button></div></div>
      <p class="small muted">Work on paper without notes. Solutions stay hidden until you confirm you have finished.</p></div>
    <div class="card md" style="margin-top:10px">${md(exam)}</div>
    <div class="card" style="margin-top:10px">
      ${r.revealed ? `<div class="md">${md(sol)}</div>` : `<button class="primary" id="mReveal">I have finished my attempt — show the answer key</button>`}
      <div class="row" style="margin-top:12px"><b>My score:</b><input type="number" id="mPct" min="0" max="100" style="width:90px" value="${r.pct ?? ''}"> %
        <label class="row small"><input type="checkbox" id="mTimed" ${r.timed ? 'checked' : ''}> done timed, without notes</label><button id="mSave">Save score</button>
        ${r.pct != null ? `<span class="pill ${r.pct >= 95 ? 'good' : 'acc'}">saved ${r.pct}% on ${new Date(r.date).toLocaleDateString('en-GB')}</span>` : ''}</div>
      <p class="tiny muted">Chapter-mock scores also count as mastery assessments for the chapter.</p></div>`;
}
function bindMock(cid, key, rerender) {
  const k = cid + ':' + key;
  const st = $('#mStart'); if (st) st.onclick = () => {
    ask('Timer length in minutes?', {input: key.startsWith('ch') ? '45' : '90', type: 'number', ok: 'Start'}).then(v => { const mins = parseInt(v, 10); if (!mins) return;
    const end = Date.now() + mins * 6e4; clearInterval(window._mt);
    window._mt = setInterval(() => { const el = $('#mTimer'); if (!el) return clearInterval(window._mt); const ms = end - Date.now();
      el.textContent = ms > 0 ? `${Math.floor(ms / 6e4)}:${String(Math.floor(ms % 6e4 / 1000)).padStart(2, '0')}` : 'TIME UP'; }, 500);
    });
  };
  const rv = $('#mReveal'); if (rv) rv.onclick = () => ask('Show the answer key? Only do this after finishing your attempt.', {ok: 'Show answers'}).then(ok => { if (!ok) return; (S.mocks[k] ||= {}).revealed = nowStamp(); save(); rerender(); });
  const sv = $('#mSave'); if (sv) sv.onclick = () => {
    const pct = parseFloat($('#mPct').value); if (isNaN(pct) || pct < 0 || pct > 100) return toast('Enter a score between 0 and 100');
    const timed = $('#mTimed').checked; Object.assign(S.mocks[k] ||= {}, {pct, timed, date: nowStamp()});
    if (key.startsWith('ch')) chS(cid, +key.slice(2)).assessments.push({date: nowStamp(), pct, timed, label: 'Chapter mock'});
    save(); toast('Score saved'); rerender();
  };
}
function masteryHTML(cid, n) {
  const st = chS(cid, n), pr = chapterProofs(cid, n), lvl = masteryLevel(cid, n);
  const L = ['Materials not generated', 'Materials completed', 'Understanding (revised)', 'Independent application (quiz ≥15/20)', 'Advanced application (≥18/20 or ≥90%)', 'EXAM MASTERY'];
  return `<div class="card"><h3 style="margin-top:0">Mastery level: ${lvl}/5 — ${L[lvl]}</h3>
    <div class="bar"><i style="width:${lvl * 20}%"></i></div>
    <p class="small muted">Mastered = at least two independent assessments ≥95%, at least one timed${pr.length ? ', and every required proof reproduced alone' : ''}. Ticking “revised” never makes a chapter mastered.</p>
    ${pr.length ? `<label class="row" style="margin:10px 0"><input type="checkbox" id="proofsOK" ${st.proofsOK ? 'checked' : ''}> I reproduced the required proof(s) alone on a blank page: <b>${pr.map(esc).join(', ')}</b></label>` : ''}
    <h3>Quiz attempts</h3><table class="tbl"><tr><th>Date</th><th>Score</th><th>Result</th><th>Timed</th></tr>${st.attempts.map(a => `<tr><td>${new Date(a.date).toLocaleString('en-GB')}</td><td>${a.score}/20</td><td>${band(a.score)[0]}${a.practice ? ' (practice)' : ''}</td><td>${a.timed ? 'yes' : ''}</td></tr>`).join('') || '<tr><td colspan=4 class="muted">No attempts yet.</td></tr>'}</table>
    <h3>Assessments counted for mastery</h3><table class="tbl"><tr><th>Date</th><th>Type</th><th>Score</th><th>Timed</th></tr>${st.assessments.map(a => `<tr><td>${new Date(a.date).toLocaleDateString('en-GB')}</td><td>${esc(a.label)}</td><td>${a.pct}%</td><td>${a.timed ? 'yes' : ''}</td></tr>`).join('') || '<tr><td colspan=4 class="muted">None yet.</td></tr>'}</table>
    <div class="row" style="margin-top:10px"><span class="small">Add an independent assessment (e.g. redone TD, exam question):</span><input id="asPct" type="number" min="0" max="100" style="width:80px" placeholder="%"><label class="small row"><input type="checkbox" id="asTimed"> timed</label><button id="asAdd">Add</button></div></div>`;
}
function bindMastery(cid, n, rerender) {
  const st = chS(cid, n);
  const p = $('#proofsOK'); if (p) p.onchange = e => { st.proofsOK = e.target.checked ? nowStamp() : null; save(); rerender(); };
  const a = $('#asAdd'); if (a) a.onclick = () => { const pct = parseFloat($('#asPct').value); if (isNaN(pct)) return; st.assessments.push({date: nowStamp(), pct, timed: $('#asTimed').checked, label: 'Independent assessment'}); save(); rerender(); };
}

/* ---------------- quiz ---------------- */
function band(s) { return s >= 18 ? ['Excellent understanding', 'good'] : s >= 15 ? ['Passed — can progress', 'good'] : s >= 12 ? ['Insufficient — additional practice required', 'warn'] : ['Not passed — revise the chapter', 'bad']; }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function drawQuiz(cid, n, practice) {
  const bank = CONTENT[cid].chapters[n].quiz.map((q, i) => ({...q, idx: i}));
  const st = chS(cid, n); const last = st.attempts.length ? st.attempts[st.attempts.length - 1] : null;
  const wrongEver = new Set(st.attempts.flatMap(a => a.wrong || []));
  const rightLater = new Set(); st.attempts.forEach(a => (a.right || []).forEach(i => rightLater.add(i)));
  if (practice) {
    const wrong = bank.filter(q => wrongEver.has(q.idx));
    const topics = new Set(wrong.map(q => q.topic));
    const related = bank.filter(q => !wrongEver.has(q.idx) && topics.has(q.topic));
    return shuffle(wrong).concat(shuffle(related)).concat(shuffle(bank.filter(q => !wrongEver.has(q.idx) && !topics.has(q.topic)))).slice(0, 20);
  }
  const lastSet = new Set(last ? last.qids : []);
  const unresolved = bank.filter(q => wrongEver.has(q.idx));
  const fresh = bank.filter(q => !lastSet.has(q.idx) && !wrongEver.has(q.idx));
  const rest = bank.filter(q => lastSet.has(q.idx) && !wrongEver.has(q.idx));
  return shuffle(shuffle(unresolved).slice(0, 6).concat(shuffle(fresh)).concat(shuffle(rest)).slice(0, 20));
}
function vQuiz(cid, n, practice) {
  const c = CBY[cid], K = CONTENT[cid] && CONTENT[cid].chapters[n];
  if (!K || !K.quiz || !K.quiz.length) return vChapter(cid, n);
  const isMath = c.type === 'math';
  // option order is fixed at build time (answers are spread over A–D) so that the
  // explanations' letter references stay correct; the question order is randomised.
  const qs = drawQuiz(cid, n, practice);
  page('courses', `<p><a href="#/course/${cid}/ch/${n}">← back to chapter</a></p>
    <h1>${practice ? 'Targeted practice' : 'TEST MY KNOWLEDGE'} — ${esc(c.short)} ch.${n}</h1>
    <p class="muted small">${qs.length} questions${isMath ? ' · written exercises (no multiple choice): solve on paper, write your final answer, then self-mark honestly against the full solution' : ' · one correct answer per question'} · pass mark 15/20${qs.length < 20 ? ` · <b>this bank currently has only ${qs.length} questions</b>` : ''}${practice ? ' · practice attempts do not unlock chapters' : ''}.</p>
    <div class="card row"><label class="row"><input type="checkbox" id="timed"> Timed mode (${isMath ? 40 : 20} min, counts as a timed assessment)</label><span class="timer" id="qt"></span></div>
    <form id="qf">${qs.map((q, i) => `<div class="q" id="q${i}"><div class="small muted">Question ${i + 1}${q.topic ? ' · ' + esc(q.topic) : ''}</div><div class="md">${md(q.q)}</div>
      ${isMath ? `<textarea name="a${i}" placeholder="Your answer / working"></textarea><div class="sol hide"></div>` :
        `<div class="opts">${q.options.map((o, j) => `<label class="opt"><input type="radio" name="a${i}" value="${j}"><b>${'ABCD'[j]}.</b><div class="md" style="flex:1">${md(o)}</div></label>`).join('')}</div><div class="sol hide"></div>`}</div>`).join('')}</form>
    <div class="sticky-bar"><span id="qprog" class="small muted"></span><button class="primary big" id="qsubmit">Submit answers</button></div>`);
  let timed = false, timer = null;
  $('#timed').onchange = e => { timed = e.target.checked; clearInterval(timer); if (!timed) return $('#qt').textContent = '';
    const end = Date.now() + (isMath ? 40 : 20) * 6e4; timer = setInterval(() => { const ms = end - Date.now(); if (!$('#qt')) return clearInterval(timer);
      $('#qt').textContent = ms > 0 ? `${Math.floor(ms / 6e4)}:${String(Math.floor(ms % 6e4 / 1000)).padStart(2, '0')}` : 'TIME UP'; if (ms <= 0) { clearInterval(timer); submit(true); } }, 500); };
  const prog = () => { const f = new FormData($('#qf')); const a = qs.filter((q, i) => (f.get('a' + i) || '').toString().trim() !== '').length; $('#qprog').textContent = `${a}/${qs.length} answered`; };
  $('#qf').oninput = prog; prog();
  let submitted = false;
  const submit = (force) => {
    if (submitted) return;
    const f = new FormData($('#qf'));
    if (!force && !isMath && qs.some((q, i) => f.get('a' + i) == null)) { ask('Some questions are unanswered (they count as wrong). Submit anyway?', {ok: 'Submit'}).then(ok => ok && submit(true)); return; }
    submitted = true; clearInterval(timer);
    if (isMath) return mathMark(cid, n, qs, f, timed, practice);
    const wrong = [], right = [];
    qs.forEach((q, i) => {
      const a = f.get('a' + i); const ok = a != null && +a === q.answer;
      (ok ? right : wrong).push(q.idx);
      const box = $('#q' + i);
      box.querySelectorAll('label.opt').forEach((l, j) => { l.querySelector('input').disabled = true; if (j === q.answer) l.classList.add('right'); else if (a != null && +a === j) l.classList.add('wrong'); });
      const sol = box.querySelector('.sol'); sol.classList.remove('hide');
      sol.innerHTML = `<div class="flag ${ok ? 'info' : 'bad'}" style="margin-top:10px"><b>${ok ? '✓ Correct' : '✗ Incorrect'} — answer ${'ABCD'[q.answer]}.</b><div class="md small">${md(q.why || '')}</div></div>`;
      if (!ok) logMistake(cid, n, q, a == null ? '(no answer)' : q.options[+a], q.options[q.answer]);
    });
    finish(cid, n, qs, right, wrong, timed, practice);
  };
  $('#qsubmit').onclick = () => submit(false);
}
function mathMark(cid, n, qs, f, timed, practice) {
  qs.forEach((q, i) => { const box = $('#q' + i); box.querySelector('textarea').readOnly = true; const sol = box.querySelector('.sol'); sol.classList.remove('hide');
    sol.innerHTML = `<div class="flag info" style="margin-top:10px"><b>Full solution</b><div class="md small">${md(q.answer)}</div></div><label class="row" style="font-weight:700"><input type="checkbox" class="selfok" data-i="${i}" style="width:20px;height:20px;accent-color:var(--good)"> My answer was fully correct (method + result)</label>`; });
  const bar = document.querySelector('.sticky-bar'); bar.innerHTML = '<span class="small">Tick each question you got fully right, then save.</span><button class="primary big" id="msave">Save my score</button>';
  $('#msave').onclick = () => {
    const right = [], wrong = [];
    qs.forEach((q, i) => { const ok = document.querySelector(`.selfok[data-i="${i}"]`).checked; (ok ? right : wrong).push(q.idx);
      if (!ok) logMistake(cid, n, q, (f.get('a' + i) || '(blank)').toString(), q.answer); });
    document.querySelectorAll('.selfok').forEach(x => x.disabled = true);
    finish(cid, n, qs, right, wrong, timed, practice);
  };
}
function logMistake(cid, n, q, your, correct) {
  const arr = (S.mistakes[cid] ||= []);
  const id = cid + ':' + n + ':' + q.idx;
  const ex = arr.find(m => m.id === id && !m.resolved);
  if (ex) { ex.count = (ex.count || 1) + 1; ex.date = nowStamp(); ex.your = your; return; }
  arr.push({id, ch: n, where: `${CBY[cid].short} ch.${n}`, topic: q.topic || '—', q: q.q, your: String(your), correct: String(correct), why: q.why || '', date: nowStamp(), resolved: false, count: 1});
}
function finish(cid, n, qs, right, wrong, timed, practice) {
  const st = chS(cid, n);
  // correct answers now resolve earlier mistakes on those questions
  (S.mistakes[cid] || []).forEach(m => { if (!m.resolved && m.ch === n && right.includes(+m.id.split(':')[2])) { m.resolved = nowStamp(); } });
  const score = Math.round(right.length / qs.length * 20 * 10) / 10;
  const att = {date: nowStamp(), score, timed, practice: !!practice, qids: qs.map(q => q.idx), wrong, right};
  st.attempts.push(att);
  if (!practice) st.assessments.push({date: att.date, pct: Math.round(score / 20 * 100), timed, label: 'Knowledge quiz' + (timed ? ' (timed)' : '')});
  save();
  const [b, cls] = band(score);
  const topics = [...new Set(qs.filter(q => wrong.includes(q.idx)).map(q => q.topic).filter(Boolean))];
  const c = CBY[cid], next = c.chapters.find(x => x.n === n + 1);
  const res = document.createElement('div'); res.className = 'card'; res.style.marginBottom = '14px';
  res.innerHTML = `<div class="row between"><div><div class="score">${score}/20</div><span class="pill ${cls}">${b}</span></div>
    <div class="small" style="max-width:520px">${topics.length ? `<b>Concepts to revise:</b> ${topics.map(esc).join(' · ')}` : '<b>No concept to revise — perfect.</b>'}
      <br>${!practice && score >= 15 ? (chS(cid, n).revised ? (next ? `Chapter ${n + 1} is now unlocked.` : 'Course chapters complete!') : 'Tick “I have finished revising this chapter” to unlock the next chapter.') : ''}</div></div>
    <div class="row" style="margin-top:12px"><a href="#/course/${cid}/ch/${n}"><button>Back to chapter</button></a>
      <button class="primary" onclick="location.hash='#/quiz/${cid}/${n}?r='+Date.now()">Retake a NEW quiz</button>
      ${wrong.length ? `<button onclick="location.hash='#/quiz/${cid}/${n}/practice?r='+Date.now()">Targeted practice on my mistakes</button>` : ''}
      ${next && isUnlocked(cid, n + 1) ? `<a href="#/course/${cid}/ch/${n + 1}"><button class="good">Next chapter →</button></a>` : ''}</div>`;
  $('main').insertBefore(res, $('main').children[2]);
  document.querySelector('.sticky-bar').remove();
  window.scrollTo({top: 0, behavior: 'smooth'});
}

/* ---------------- full docs ---------------- */
function vDoc(cid, which) {
  const c = CBY[cid], K = CONTENT[cid] || {}; const src = {full: K.complete, proofs: K.proofs, final: K.final}[which];
  page('courses', `<p><a href="#/course/${cid}">← ${esc(c.name)}</a></p><div class="card md">${md(src)}</div>`);
}
function vMock(cid, m) {
  const c = CBY[cid], M = CONTENT[cid] && CONTENT[cid].mocks && CONTENT[cid].mocks[m]; if (!M) return vCourse(cid);
  page('courses', `<p><a href="#/course/${cid}">← ${esc(c.name)}</a></p><h1>${esc(M.title)}</h1>${mockHTML(cid, 'mock' + m, M.exam, M.sol, 'General mock exam')}`);
  bindMock(cid, 'mock' + m, () => vMock(cid, m));
}

/* ---------------- mistakes / exams / library / backup ---------------- */
function vMistakes(only) {
  const list = COURSES.filter(c => !only || c.id === only).map(c => {
    const ms = (S.mistakes[c.id] || []).slice().sort((a, b) => (a.resolved ? 1 : 0) - (b.resolved ? 1 : 0) || b.date.localeCompare(a.date));
    if (!ms.length) return '';
    return `<h2><span class="dot" style="background:${c.color}"></span> ${esc(c.name)} — ${ms.filter(m => !m.resolved).length} open</h2>` + ms.map(m => `<div class="card" style="margin-bottom:8px;${m.resolved ? 'opacity:.6' : ''}">
      <div class="row between"><b>${esc(m.where)} · ${esc(m.topic)}</b><span class="pill ${m.resolved ? 'good' : 'bad'}">${m.resolved ? 'resolved' : 'open'}${m.count > 1 ? ' · missed ×' + m.count : ''}</span></div>
      <div class="md small">${md(m.q)}</div>
      <div class="small"><b>My answer:</b> ${esc(m.your)}</div><div class="small"><b>Correct:</b></div><div class="md small">${md(m.correct)}</div>
      ${m.why ? `<details><summary class="small" style="cursor:pointer">Why — the underlying misunderstanding</summary><div class="md small">${md(m.why)}</div></details>` : ''}
      <div class="row small" style="margin-top:6px"><span class="muted">What to revise:</span> <a href="#/course/${c.id}/ch/${m.ch}">chapter ${m.ch} — ${esc(m.topic)}</a> · <a href="#/quiz/${c.id}/${m.ch}/practice">re-test with a similar question →</a></div></div>`).join('');
  }).join('');
  page('mist', `<h1>Mistake log</h1><p class="muted small">Every wrong quiz answer is logged automatically. A mistake is resolved when you answer that question correctly in a later quiz. Targeted practice pulls your wrong questions plus questions on the same topics.</p>${list || '<div class="card muted">No mistakes logged yet.</div>'}`);
}
function vExams() {
  const now = new Date();
  page('exams', `<h1>Exams</h1>${eventsCard()}<div class="grid g2">${exams().map(e => { const s = courseStats(e.c.id); return `<div class="card course-card" style="--c:${e.c.color}">
    <div class="row between"><b>${esc(e.c.name)}</b><span class="pill ${e.t - now < 7 * 864e5 ? 'bad' : ''}">in ${countdownStr(e.t - now)}</span></div>
    <div class="small muted">${fmtDate(e.c.exam.slice(0, 10), {weekday:'long', day:'numeric', month:'long', year:'numeric'})} · ${e.c.exam.slice(11)}</div>
    <div style="margin-top:10px">${readiness(e.c.id)}</div></div>`; }).join('')}
    ${COURSES.filter(c => !c.exam).map(c => `<div class="card course-card" style="--c:${c.color}"><b>${esc(c.name)}</b><div class="small muted">${esc(c.examNote || 'Date TBC')}</div><div style="margin-top:10px">${readiness(c.id)}</div></div>`).join('')}</div>`);
}
function vLibrary() { page('lib', `<div class="card md">${md(META.inventory)}</div>`); }
function vBackup() {
  const snaps = lsKeys().filter(k => k.startsWith('fep_snap_')).sort().reverse();
  page('bak', `<h1>Reminders & backup</h1>${remindersCard()}<h2>Backup & restore</h2><div class="card"><p>Your progress is saved automatically in this browser (and a daily snapshot is kept for 7 days). Browsers can still lose it if you clear site data, so <b>export a backup file regularly</b> (e.g. weekly) and keep it in this folder.</p>
    <div class="row"><button class="primary" id="exp">Export progress (.json)</button><button id="cpy">Copy backup text</button><label class="row"><input type="file" id="imp" accept=".json"></label></div>
    <p class="small muted">On a phone, use <b>Copy backup text</b> and paste it into a note. To restore, paste the text below.</p>
    <textarea id="bakTxt" placeholder="Backup text appears here, or paste a backup to restore it"></textarea>
    <div class="row"><button id="bakRestore">Restore from pasted text</button></div>
    <h3>Daily snapshots in this browser</h3>${snaps.map(k => `<div class="row"><span>${k.slice(9)}</span><button data-snap="${k}">Restore</button></div>`).join('') || '<p class="muted">None yet.</p>'}
    <h3>Theme</h3><div class="row"><button data-th="light">Light</button><button data-th="dark">Dark</button><button data-th="">System</button></div>
    <h3 style="color:var(--bad)">Reset</h3><button id="reset">Erase all progress…</button></div>`);
  bindReminders();
  $('#exp').onclick = () => { const b = new Blob([JSON.stringify(S, null, 1)], {type: 'application/json'}); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `exam-prep-progress-${todayISO()}.json`; a.click(); $('#bakTxt').value = JSON.stringify(S); toast('If no file downloaded, copy the backup text from the box below'); };
  $('#cpy').onclick = () => { const t = JSON.stringify(S); $('#bakTxt').value = t; const sel = () => { $('#bakTxt').select(); toast('Backup text selected: copy it'); };
    try { navigator.clipboard.writeText(t).then(() => toast('Backup copied'), sel); } catch (e) { sel(); } };
  const restore = t => { try { const o = JSON.parse(t); if (!o.tasks || !o.ch) throw 0; ask('Replace current progress with this backup?', {ok: 'Replace'}).then(ok => { if (!ok) return; S = o; save(); toast('Progress restored'); }); } catch (x) { toast('Not a valid backup'); } };
  $('#bakRestore').onclick = () => restore($('#bakTxt').value.trim());
  $('#imp').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(restore); };
  document.querySelectorAll('[data-snap]').forEach(b => b.onclick = () => ask('Restore this snapshot?', {ok: 'Restore'}).then(ok => { if (ok) { S = JSON.parse(localStorage.getItem(b.dataset.snap)); save(); toast('Restored'); } }));
  document.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { try { localStorage.setItem('fep_theme', b.dataset.th); } catch (e) {} applyTheme(); });
  $('#reset').onclick = () => ask('Erase ALL progress? Export a backup first.', {ok: 'Erase'}).then(ok => ok && ask('Really erase everything? This cannot be undone.', {ok: 'Erase everything'})).then(ok => { if (ok) { S = blank(); save(); toast('Progress erased'); } });
}
/* ---------------- grades: what I need to pass (data/grades.js + grades typed in the app) ---------------- */
const GR = window.GRADES || {units: [], passUnit: 50, passCourse: 35};
const gVal = it => (S.grades && Object.prototype.hasOwnProperty.call(S.grades, it.id)) ? S.grades[it.id] : (it.g ?? null);
const r1 = x => Math.round(x * 10) / 10;
function courseState(c) {
  const td = todayISO();
  const done = c.items.filter(it => gVal(it) != null), rest = c.items.filter(it => gVal(it) == null);
  const wg = done.reduce((a, it) => a + it.w, 0), wr = rest.reduce((a, it) => a + it.w, 0) / 100;
  const pts = done.reduce((a, it) => a + it.w * gVal(it), 0) / 100;
  const avg = wg ? pts * 100 / wg : null;
  const x35 = wr ? (GR.passCourse - pts) / wr : null;
  return {c, done, rest, wr, pts, avg, x35, pending: rest.filter(it => it.date && it.date < td), unknown: c.items.some(it => it.unknown)};
}
function unitState(u, target) {
  const cs = u.courses.map(courseState);
  const E = cs.reduce((a, s) => a + s.c.ects, 0);
  const graded = cs.filter(s => s.avg != null);
  const now = graded.length ? graded.reduce((a, s) => a + s.c.ects * s.avg, 0) / graded.reduce((a, s) => a + s.c.ects, 0) : null;
  // uniform grade x on every remaining assessment so that the unit average reaches the target,
  // with every course kept at >= the course minimum (courses that need more are fixed at their minimum first)
  const fixed = new Set(); let x = null;
  for (let k = 0; k < 10; k++) {
    const free = cs.filter(s => s.wr > 0 && !fixed.has(s));
    let need = target * E - cs.reduce((a, s) => a + s.c.ects * s.pts, 0);
    cs.filter(s => fixed.has(s)).forEach(s => { need -= s.c.ects * s.wr * s.x35; });
    const den = free.reduce((a, s) => a + s.c.ects * s.wr, 0);
    x = den ? need / den : null;
    const bump = free.filter(s => x != null && s.x35 > x);
    if (!bump.length) break;
    bump.forEach(s => fixed.add(s));
  }
  cs.forEach(s => { s.need = s.wr ? (fixed.has(s) ? s.x35 : Math.max(x ?? -Infinity, s.x35)) : null; });
  const final = cs.every(s => !s.wr) ? cs.reduce((a, s) => a + s.c.ects * s.pts, 0) / E : null;
  return {u, cs, E, now, x, final};
}
function needLabel(n) {
  if (n == null) return '<span class="muted">—</span>';
  if (n <= 0) return '<span class="pill good">secured</span>';
  if (n > 100) return '<span class="pill bad">not reachable</span>';
  return `<b>${Math.ceil(n * 10) / 10}%</b>`;
}
function focusList(target) {
  const out = [];
  GR.units.forEach(u => unitState(u, target).cs.forEach(s => {
    if (!s.wr) return;
    const perf = s.avg ?? 50, gap = s.need - perf, stakes = s.c.ects * s.wr;
    out.push({s, u, perf, gap, score: gap + 3 * stakes});
  }));
  return out.sort((a, b) => b.score - a.score);
}
const focusLevel = f => f.s.need > 100 || f.score > 8 ? ['bad', 'High priority'] : f.score > 2 ? ['warn', 'Medium'] : ['good', 'On track'];
function focusWhy(f) {
  const n = Math.max(0, Math.ceil(f.s.need * 10) / 10), rem = Math.round(f.s.wr * 100);
  const so = f.s.avg != null ? `you average ${r1(f.s.avg)}% so far` : 'no grade yet';
  return `${so}; you need ${n}% on the remaining ${rem}% of the grade (${f.s.c.ects} ECTS)${f.s.unknown ? ' — breakdown not entered yet' : ''}`;
}
function upcoming(target) {
  const td = todayISO(), rows = [];
  GR.units.forEach(u => unitState(u, target).cs.forEach(s => s.rest.forEach(it => rows.push({it, s, u, past: it.date && it.date < td}))));
  return rows.sort((a, b) => (a.it.date || '9').localeCompare(b.it.date || '9'));
}
function gradesGoal() { return (S.gradeGoal || GR.passUnit); }
function gradesCard() {
  if (!GR.units.length) return '';
  const T = gradesGoal(), up = upcoming(T).filter(r => !r.past).slice(0, 4), foc = focusList(T).slice(0, 3);
  return `<div class="card" style="margin-top:14px"><div class="row between"><div class="small muted" style="font-weight:600">GRADES — WHAT I NEED (goal ${T}% per unit)</div><a class="small" href="#/grades">all grades →</a></div>
    <div class="grid g2" style="margin-top:8px"><div><div class="small"><b>Next exams</b></div>${up.map(r => `<div class="small row between" style="padding:3px 0"><span>${r.it.date ? fmtDate(r.it.date, {day: 'numeric', month: 'short'}) : 'date TBC'} · ${esc(r.s.c.name)} <span class="muted">${esc(r.it.name)}</span></span>${needLabel(r.s.need)}</div>`).join('')}</div>
    <div><div class="small"><b>Focus first</b></div>${foc.map(f => { const [k, l] = focusLevel(f); return `<div class="small row" style="padding:3px 0;gap:6px"><span class="pill ${k}">${l}</span>${f.s.c.app ? `<a href="#/course/${f.s.c.app}/s/exercises">${esc(f.s.c.name)}</a>` : esc(f.s.c.name)}</div>`; }).join('')}</div></div></div>`;
}
function vGrades() {
  const T = gradesGoal(), U = GR.units.map(u => unitState(u, T)), td = todayISO();
  const status = us => { if (us.final != null) return us.final >= T ? ['good', 'Passed'] : ['bad', 'Below goal'];
    if (us.cs.some(s => s.need > 100) || us.x > 100) return ['bad', 'Not reachable'];
    if (us.x <= 0) return ['good', 'Secured'];
    return us.x > 60 ? ['bad', 'At risk'] : us.x > 45 ? ['warn', 'Needs work'] : ['good', 'On track']; };
  const ups = upcoming(T), pend = ups.filter(r => r.past), next = ups.filter(r => !r.past);
  const html = `<h1>My grades</h1>
    <p class="muted small">To pass: <b>each unit ≥ ${GR.passUnit}%</b> (ECTS-weighted average of its courses) and <b>each course ≥ ${GR.passCourse}%</b>. "Need" = the grade to get on <b>every remaining exam</b> of that course to reach the goal. Type a new grade in the boxes below as soon as you get it: everything recalculates.</p>
    <div class="row"><span class="small"><b>Goal per unit:</b></span>${[50, 60, 70].map(g => `<button class="${g === T ? 'primary' : ''}" data-goal="${g}">${g === 50 ? '50% (pass)' : g + '%'}</button>`).join('')}</div>
    <div class="grid g4" style="margin-top:14px">${U.map(us => { const [k, l] = status(us); return `<div class="card"><div class="row between"><b>${esc(us.u.name)}</b><span class="pill ${k}">${l}</span></div>
      <div class="kpi" style="margin-top:6px">${us.now != null ? r1(us.now) + '%' : '—'}<small>now</small></div>
      <div class="small">Need on remaining exams: ${needLabel(us.x)}</div><div class="tiny muted">${us.E} ECTS</div></div>`; }).join('')}</div>
    ${pend.length ? `<div class="flag info"><b>Results awaited:</b> ${pend.map(r => `${esc(r.s.c.name)} — ${esc(r.it.name)} (${fmtDate(r.it.date, {day: 'numeric', month: 'short'})})`).join('; ')}. Enter them below when you get them.</div>` : ''}
    <h2>Next exams — the grade I need</h2>
    <div class="card scroll-x"><table class="tbl"><tr><th>Date</th><th>Course</th><th>Exam</th><th>Weight</th><th>Need</th></tr>
      ${next.map(r => `<tr><td>${r.it.date ? fmtDate(r.it.date, {weekday: 'short', day: 'numeric', month: 'short'}) : 'TBC'}</td><td>${esc(r.s.c.name)}</td><td class="small">${esc(r.it.name)}${r.it.unknown ? ' <span class="pill warn">details?</span>' : ''}</td><td>${r.it.w}%</td><td>${needLabel(r.s.need)}</td></tr>`).join('')}</table></div>
    <h2>Where to put more time</h2>
    <p class="small muted">Ranked by how much better you must do than your current average, and by how much of the grade is still open. Start each study session with the top courses; use the extra exercises and mocks.</p>
    <div class="card">${focusList(T).map((f, i) => { const [k, l] = focusLevel(f); return `<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line)"><div style="min-width:0;flex:1"><div><b>${i + 1}. ${esc(f.s.c.name)}</b> <span class="pill ${k}">${l}</span></div><div class="small muted">${focusWhy(f)}</div></div>
      ${f.s.c.app ? `<div class="row"><a class="btnlink" href="#/course/${f.s.c.app}/s/exercises">Exercises</a><a class="btnlink" href="#/course/${f.s.c.app}/s/mocks">Mocks</a></div>` : ''}</div>`; }).join('')}</div>
    <h2>All grades</h2>
    ${U.map(us => `<div class="card" style="margin-bottom:12px"><div class="row between"><h3 style="margin:0">${esc(us.u.name)}</h3><span class="small">now <b>${us.now != null ? r1(us.now) + '%' : '—'}</b> · goal ${T}%</span></div>
      ${us.cs.map(s => `<div style="margin-top:12px"><div class="row between"><b class="small">${esc(s.c.name)} <span class="muted">(${s.c.ects} ECTS)</span></b><span class="small">avg ${s.avg != null ? r1(s.avg) + '%' : '—'} · need ${needLabel(s.need)}</span></div>
        <div class="scroll-x"><table class="tbl small">${s.c.items.map(it => { const v = gVal(it); return `<tr><td>${esc(it.name)}${it.unknown ? ' <span class="pill warn">details?</span>' : ''}</td><td class="muted">${it.date ? fmtDate(it.date, {day: 'numeric', month: 'short'}) : '—'}</td><td>${it.w}%</td>
          <td><input type="number" inputmode="decimal" min="0" max="100" step="0.1" style="width:80px" data-grade="${it.id}" value="${v ?? ''}" placeholder="${it.date && it.date < td ? 'awaited' : '—'}"> %</td></tr>`; }).join('')}</table></div></div>`).join('')}</div>`).join('')}
    <p class="small muted">Grades you type are saved on this device (and in Backup). Courses marked <span class="pill warn">details?</span> assume one final worth 100% until the real breakdown is added. <button id="grReset">Reset to the school values</button></p>`;
  const y = window.scrollY; page('grades', html); if (vGrades._keep) window.scrollTo(0, y); vGrades._keep = false;
  document.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => { S.gradeGoal = +b.dataset.goal; save(); vGrades._keep = true; vGrades(); });
  document.querySelectorAll('[data-grade]').forEach(inp => inp.onchange = () => {
    const v = inp.value.trim(); S.grades = S.grades || {};
    if (v === '') S.grades[inp.dataset.grade] = null; else { const n = Math.max(0, Math.min(100, +v)); if (isNaN(n)) return; S.grades[inp.dataset.grade] = n; }
    save(); toast('Grade saved — recalculated'); vGrades._keep = true; vGrades();
  });
  $('#grReset').onclick = () => ask('Remove the grades you typed and go back to the values from the school page?', {ok: 'Reset'}).then(ok => { if (ok) { S.grades = {}; save(); vGrades(); } });
}

/* ---------------- push reminders (sent by the GitHub scheduled task, see reminders/send.py) ---------------- */
const VAPID_PUBLIC = 'BAZrDoDjPo6RshcT3KmmnalsN491caAoHcx6QfgHvGnh2hT10SPCdVTgQwPD6pUODy7idFMFkFJANidfbTbIDVA';
function pushInfo() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const framed = window.top !== window.self;
  const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  const ok = !framed && secure && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  return {ios, standalone, framed, secure, ok};
}
function remindersCard() {
  const i = pushInfo(); let saved = ''; try { saved = localStorage.getItem('fep_push_sub') || ''; } catch (e) {}
  let body;
  if (i.framed || !i.secure) body = `<p>Reminders only work on your own website address (GitHub Pages), not inside this preview. Open the website, then come back to this page.</p>`;
  else if (i.ios && !i.standalone) body = `<p><b>On iPhone:</b> first add this website to your home screen (Safari → Share → <b>Add to Home Screen</b>), open it from the new icon, then come back to this page and tap the button.</p>`;
  else if (!i.ok) body = `<p>This browser does not support notifications. On a computer use Safari or Chrome; on iPhone use the home-screen icon (iOS 16.4 or newer).</p>`;
  else body = `<p>You'll get a reminder of the day's tasks at <b>17:45 on weekdays</b> and <b>8:45 at weekends</b>, exam countdowns (7, 3 and 1 day before), and a good-luck message at 7:00 on exam days.</p>
    <div class="row"><button class="primary" id="pushOn">Turn on reminders on this device</button><button id="pushTest">Send a test notification</button></div>
    <div id="pushOut" ${saved ? '' : 'hidden'}><p class="small" style="margin-top:12px"><b>Last step:</b> copy this device code and add it to GitHub (see the setup guide). Each device has its own code.</p>
    <textarea id="pushSub" readonly>${esc(saved)}</textarea><div class="row"><button id="pushCopy">Copy device code</button></div></div>`;
  return `<div class="card"><h3 style="margin-top:0">🔔 Phone & computer reminders</h3>${body}</div>`;
}
function b64uToBytes(s) { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function swReg() { const r = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; return r; }
function bindReminders() {
  const on = $('#pushOn'); if (!on) return;
  on.onclick = async () => {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return toast('Notifications are blocked: allow them in the browser or phone settings');
      const reg = await swReg();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64uToBytes(VAPID_PUBLIC)});
      const code = JSON.stringify(sub.toJSON());
      try { localStorage.setItem('fep_push_sub', code); } catch (e) {}
      $('#pushSub').value = code; $('#pushOut').hidden = false; toast('Reminders allowed on this device');
    } catch (e) { toast('Could not turn on reminders: ' + e.message); }
  };
  $('#pushTest').onclick = async () => {
    try {
      if (Notification.permission !== 'granted') return toast('Tap "Turn on reminders" first');
      const reg = await swReg();
      await reg.showNotification('Final Exam Prep', {body: 'Notifications work on this device ✅', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png'});
    } catch (e) { toast('Test failed: ' + e.message); }
  };
  $('#pushCopy').onclick = () => { const t = $('#pushSub'); const sel = () => { t.select(); toast('Code selected: copy it'); };
    try { navigator.clipboard.writeText(t.value).then(() => toast('Device code copied'), sel); } catch (e) { sel(); } };
}
function applyTheme() { let t = ''; try { t = localStorage.getItem('fep_theme') || ''; } catch (e) {} if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }

/* ---------------- router ---------------- */
function route() {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  if (!h.length) return vDashboard();
  const [a, b, c, d, e] = h;
  if (a === 'calendar') return vCalendar();
  if (a === 'day') return vDay(b);
  if (a === 'progress') return vProgress();
  if (a === 'courses') return vCourses();
  if (a === 'exams') return vExams();
  if (a === 'mistakes') return vMistakes(b);
  if (a === 'library') return vLibrary();
  if (a === 'backup') return vBackup();
  if (a === 'grades') return vGrades();
  if (a === 'quiz') return vQuiz(b, +c, d === 'practice');
  if (a === 'course') {
    if (c === 'ch') return vChapter(b, +d, e);
    if (c === 'mock') return vMock(b, d);
    if (c === 's') return vCourse(b, d);
    if (['full', 'proofs', 'final'].includes(c)) return vDoc(b, c);
    return vCourse(b);
  }
  vDashboard();
}
applyTheme();
window.addEventListener('hashchange', route);
route();
})();
