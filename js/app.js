import { db, uid, requestPersistence } from './db.js';
import { STRENGTH_EQUIPMENT, CARDIO_EQUIPMENT, STRETCH_EQUIPMENT, HR_ZONES, equipmentName, hrZoneLabel } from './catalog.js';
import { parseRoutineJSON, exportRoutines, LLM_PROMPT, EXAMPLE, WEEKDAYS } from './schema.js';
import { esc, toast, copyText, downloadJSON, readFileText, fmtSeconds, fmtElapsed, fmtNum, todayISO, fmtDate, weekStart, plateBreakdown, icon } from './ui.js';
import { countStreak, addDays, weekdayIndex } from './stats.js';
import { startTimer, hiitPhases } from './timer.js';
import { videoSearchUrl, muscleDiagram } from './exerciseMedia.js';

// ---------------------------------------------------------------- state

const S = {
  routines: [],
  sessions: [],
  settings: { unit: 'lb', maxHR: null, goal: null }, // goal: workouts per week (null = match the active routine)
  activeId: null,
  activeRoutineId: null, // the one routine currently being run (week clock running)
  draft: null, // exercise being edited in the sheet
  sheet: null, // { onSave }
  importErrors: [],
  weekDay: null, // day picked in the weekly strip
  settingsBack: '#/', // where Settings' back link goes
  plateOpen: new Set(), // exercise ids with the plate calculator expanded
  plateCalc: {}, // exercise id -> { bar, target } (not persisted — UI only)
};

// Equipment where loading plates on a bar actually makes sense.
const BAR_EQUIPMENT = new Set(['barbell', 'ez_bar', 'trap_bar', 'smith_machine']);

const main = () => document.getElementById('main');
const routineById = (id) => S.routines.find((r) => r.id === id);
const sessionById = (id) => S.sessions.find((s) => s.id === id);
const active = () => (S.activeId ? sessionById(S.activeId) : null);
const clone = (o) => JSON.parse(JSON.stringify(o));

async function load() {
  S.routines = await db.all('routines');
  S.sessions = await db.all('sessions');
  S.settings = { ...S.settings, ...(await db.getMeta('settings', {})) };
  S.activeId = await db.getMeta('activeSessionId', null);
  S.activeRoutineId = await db.getMeta('activeRoutineId', null);
  if (S.activeRoutineId && !routineById(S.activeRoutineId)) S.activeRoutineId = null;
  if (S.activeId && !sessionById(S.activeId)) S.activeId = null;
  // A workout left "in progress" from a previous day was abandoned (app
  // closed, phone locked, etc.), not paused — close it out automatically
  // so it never sits there blocking today's workout from starting.
  if (S.activeId) {
    const s = sessionById(S.activeId);
    if (s && s.date !== todayISO()) {
      await setActive(null);
      await finalizeSession(s);
    }
  }
  sortData();
}

function sortData() {
  S.routines.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  S.sessions.sort((a, b) => (b.date + (b.startedAt || '')).localeCompare(a.date + (a.startedAt || '')));
}

// --------------------------------------------------- saving (debounced)

const pending = new Map();
function saveLater(key, fn, ms = 300) {
  clearTimeout(pending.get(key));
  pending.set(key, setTimeout(() => { pending.delete(key); fn(); }, ms));
}
function saveRoutine(r, now = false) {
  r.updatedAt = new Date().toISOString();
  const go = () => db.put('routines', clone(r));
  return now ? go() : saveLater('r' + r.id, go);
}
function saveSession(s, now = false) {
  const go = () => db.put('sessions', clone(s));
  return now ? go() : saveLater('s' + s.id, go);
}
function saveSettings() {
  saveLater('settings', () => db.setMeta('settings', S.settings));
}
async function setActive(id) {
  S.activeId = id;
  await db.setMeta('activeSessionId', id);
}
// Flush pending writes if the app is backgrounded / closed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    for (const [k, t] of pending) {
      clearTimeout(t);
      pending.delete(k);
      if (k[0] === 'r') { const r = routineById(k.slice(1)); if (r) db.put('routines', clone(r)); }
      else if (k[0] === 's') { const s = sessionById(k.slice(1)); if (s) db.put('sessions', clone(s)); }
      else if (k === 'settings') db.setMeta('settings', S.settings);
    }
  }
});

// -------------------------------------------------------------- binding
// Inputs carry data-bind="scope:path.to.field" and optional data-num.
// scope resolves to an object for the current view; edits mutate it and save.

let scopes = {};
function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
  o[keys[keys.length - 1]] = value;
}
function readInput(inp) {
  if (inp.type === 'checkbox') return inp.checked;
  if (inp.dataset.num !== undefined) {
    const v = inp.value.trim().replace(',', '.');
    if (v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return inp.value;
}
function onBind(e) {
  const inp = e.target.closest('[data-bind]');
  if (!inp) return;
  const [scope, path] = inp.dataset.bind.split(':');
  const target = scopes[scope];
  if (!target) return;
  setPath(target.obj, path, readInput(inp));
  target.save && target.save();
  if (inp.dataset.rerender !== undefined) target.rerender ? target.rerender() : render();
}
document.addEventListener('input', onBind);
document.addEventListener('change', (e) => {
  if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT' || e.target.dataset.rerender !== undefined) onBind(e);
});

// --------------------------------------------------------------- router

function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  return hash.split('/').filter(Boolean).map(decodeURIComponent);
}
function go(path) {
  const hash = '#/' + path;
  // Setting the current hash again fires no hashchange, so redraw directly
  // (e.g. starting a workout from the Workout tab).
  if (location.hash === hash) showRoute();
  else location.hash = hash;
}

function render() {
  const [view, a, b, c] = route();
  scopes = {};
  let html;
  if (view !== 'settings') S.settingsBack = location.hash || '#/';
  switch (view) {
    case 'workouts':
      html = viewWorkouts();
      break;
    case 'routine':
      html = b === 'day' ? viewDay(a, c) : viewRoutine(a);
      break;
    case 'workout':
      html = viewWorkout(S.activeId);
      break;
    case 'session':
      html = viewWorkout(a);
      break;
    case 'history':
      html = viewProgress(a === 'exercises' ? 'exercises' : 'routines');
      break;
    case 'progress':
      html = a ? viewProgressExercise(a) : viewProgress('routines');
      break;
    case 'settings':
      html = viewSettings();
      break;
    default:
      html = viewToday();
  }
  main().innerHTML = html;
  const tab = { workouts: 'workouts', routine: 'workouts', session: 'progress', history: 'progress', progress: 'progress', settings: 'settings' }[view] || 'today';
  document.querySelectorAll('[data-tab]').forEach((t) => {
    t.classList.toggle('on', t.dataset.tab === tab);
    if (t.dataset.tab === tab) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  document.querySelector('.tabbar [data-tab="today"]').classList.toggle('live', !!S.activeId);
}
function showRoute() {
  render();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', showRoute);

// --------------------------------------------------------- summaries

function unitOf(obj) {
  return (obj && obj.unit) || S.settings.unit || 'lb';
}

function setSummary(sets, unit) {
  // Group identical consecutive sets: "3 × 8 @ 135 lb RPE 8"
  const parts = [];
  let i = 0;
  while (i < sets.length) {
    const s = sets[i];
    let n = 1;
    while (i + n < sets.length && sets[i + n].weight === s.weight && sets[i + n].reps === s.reps && sets[i + n].rpe === s.rpe) n++;
    let p = `${n > 1 ? n + '×' : ''}${s.reps ?? '?'}`;
    p += s.weight != null ? ` @ ${fmtNum(s.weight)}${unit}` : ' @ BW';
    if (s.rpe != null) p += ` RPE ${fmtNum(s.rpe)}`;
    parts.push(p);
    i += n;
  }
  return parts.join(', ');
}

function holdSummary(sets) {
  const holds = sets.map((x) => x.holdSeconds);
  return holds.every((h) => h === holds[0]) ? `${holds.length} × ${holds[0] ?? '?'}s hold` : holds.map((h) => `${h ?? '?'}s`).join(', ');
}

function exerciseSummary(ex, unit) {
  if (ex.type === 'stretch') return `Stretch · ${holdSummary(ex.sets)}`;
  if (ex.type === 'strength') return `${ex.sets.length} set${ex.sets.length === 1 ? '' : 's'} · ${setSummary(ex.sets, unit)}`;
  if (ex.cardioType === 'hiit') return `HIIT · ${ex.rounds} × ${fmtSeconds(ex.workSeconds)} on / ${fmtSeconds(ex.restSeconds)} off`;
  return `Endurance · ${fmtNum(ex.durationMinutes)} min · Zone ${ex.hrZone}`;
}

function typeBadge(ex) {
  if (ex.type === 'strength') return '<span class="badge strength">Strength</span>';
  if (ex.type === 'stretch') return '<span class="badge stretch">Stretch</span>';
  if (ex.cardioType === 'hiit') return '<span class="badge hiit">HIIT</span>';
  return '<span class="badge endurance">Endurance</span>';
}

// --------------------------------------------------------- plate calculator

function initPlateCalc(id, ex, unit) {
  if (S.plateCalc[id]) return S.plateCalc[id];
  // Prefill from whatever's heaviest: a logged weight, or failing that the
  // planned/suggested weight shown faintly in the set rows.
  const weights = (ex.sets || []).map((s) => s.weight ?? suggestOf(s).weight).filter((w) => w != null);
  const firstWeight = weights.length ? Math.max(...weights) : null;
  return (S.plateCalc[id] = { bar: unit === 'kg' ? 20 : 45, target: firstWeight ?? '' });
}

function plateResultHTML(id, unit) {
  const st = S.plateCalc[id];
  const target = Number(st.target);
  const barW = Number(st.bar);
  if (!st.target || !(target > barW)) return `<div class="muted small">Enter a target weight heavier than the bar.</div>`;
  const { perSide, plates, exact } = plateBreakdown(target, barW, unit);
  if (!plates.length) return `<div class="muted small">Just the bar — no plates needed.</div>`;
  const chips = plates.map((p) => `<span class="plate-chip">${p.count}×${fmtNum(p.weight)}</span>`).join('');
  return `<div class="plate-chips">${chips}</div><div class="muted small">${fmtNum(perSide)} ${unit} per side${exact ? '' : ' (closest — exact not possible with standard plates)'}</div>`;
}

function renderPlateCalc(id, ex, unit) {
  const st = initPlateCalc(id, ex, unit);
  return `
    <div class="plate-calc">
      <div class="row tight wrap">
        <label class="inline">Bar <input class="plate-input" type="number" inputmode="decimal" data-plate="${id}" data-field="bar" value="${st.bar}"></label>
        <label class="inline">Target <input class="plate-input" type="number" inputmode="decimal" data-plate="${id}" data-field="target" value="${st.target}"></label>
        <span class="muted small">${unit}, per side</span>
      </div>
      <div id="plate-result-${id}">${plateResultHTML(id, unit)}</div>
    </div>`;
}

document.addEventListener('input', (e) => {
  const inp = e.target.closest('[data-plate]');
  if (!inp) return;
  const id = inp.dataset.plate;
  const st = S.plateCalc[id] || (S.plateCalc[id] = { bar: 45, target: '' });
  st[inp.dataset.field] = inp.value;
  const out = document.getElementById(`plate-result-${id}`);
  const unit = inp.closest('.card')?.dataset.unit || S.settings.unit;
  if (out) out.innerHTML = plateResultHTML(id, unit);
});

// Media shown on every exercise/stretch card: a muscle diagram (when the
// exercise is in the library) and a video search button.
function exerciseMedia(ex) {
  return `
    <div class="ex-media">
      ${muscleDiagram(ex.name)}
      <a class="btn small ghost vid-btn" href="${videoSearchUrl(ex.name)}" target="_blank" rel="noopener">${icon('play', 14)} Watch video</a>
    </div>`;
}

function todayWeekday() {
  return WEEKDAYS[(new Date().getDay() + 6) % 7];
}

// Suggest the day scheduled for today; otherwise the next one coming up (if
// every day has a weekday) or the next one in rotation.
function nextDayFor(r) {
  const today = r.days.find((d) => d.weekday === todayWeekday());
  if (today) return today;
  if (r.days.length && r.days.every((d) => d.weekday)) {
    const now = WEEKDAYS.indexOf(todayWeekday());
    const wait = (d) => (WEEKDAYS.indexOf(d.weekday) - now + 7) % 7;
    return [...r.days].sort((a, b) => wait(a) - wait(b))[0];
  }
  const last = S.sessions.find((s) => s.routineId === r.id && s.finishedAt);
  if (!last) return r.days[0];
  const i = r.days.findIndex((d) => d.id === last.dayId);
  return r.days[(i + 1) % r.days.length] || r.days[0];
}

// --------------------------------------------------- shared page pieces

function pageHead(eyebrow, title, sub = '') {
  return `<header class="page-head">
    <p class="eyebrow">${esc(eyebrow)}</p>
    <h1><span id="page-title">${esc(title)}</span><span class="dot">.</span></h1>
    ${sub ? `<p class="lede">${sub}</p>` : ''}
  </header>`;
}
function backLink(href, label) {
  return `<a href="${esc(href)}" class="back">${icon('back', 17)} ${esc(label)}</a>`;
}
function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// Rough length of a day, for "~45 min": lifting time + rest, or the plan.
function estimateMinutes(d) {
  let secs = 0;
  for (const ex of d.exercises) {
    if (ex.type === 'strength') secs += ex.sets.length * (40 + (ex.restSeconds || 60));
    else if (ex.type === 'stretch') secs += ex.sets.reduce((t, x) => t + (x.holdSeconds || 30) + 10, 0);
    else if (ex.cardioType === 'hiit') secs += ex.rounds * (ex.workSeconds + ex.restSeconds);
    else secs += (ex.durationMinutes || 0) * 60;
  }
  return Math.max(secs ? 5 : 0, Math.round(secs / 300) * 5);
}

const FOCUS_LABEL = { strength: 'Strength', hiit: 'Conditioning', endurance: 'Cardio', stretch: 'Mobility' };
// The kind of work a list of exercises mostly is.
function focusOf(exercises) {
  const n = {};
  for (const ex of exercises) n[kindOf(ex)] = (n[kindOf(ex)] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'strength';
}
// Pick the photo that suits a day (or routine) from its name and exercises.
function photoFor(name, exercises) {
  const focus = focusOf(exercises);
  if (focus === 'endurance') return 'cardio';
  if (focus !== 'strength') return 'core';
  const lower = /leg|lower|squat|deadlift|lunge|glute|calf|hamstring|quad|hip/i;
  if (lower.test(name)) return 'lower';
  if (/upper|push|pull|chest|back|arm|shoulder|press/i.test(name)) return 'upper';
  const hits = exercises.filter((ex) => lower.test(ex.name)).length;
  return hits * 2 >= exercises.length && hits ? 'lower' : 'upper';
}

function dayMeta(d) {
  const m = estimateMinutes(d);
  return `${m ? `~${m} min · ` : ''}${plural(d.exercises.length, 'exercise')}`;
}
function linkCard({ href, photo, tag, title, meta, extra = '', cls = '' }) {
  return `<a class="link-card ${cls}" href="${href}">
    <img src="images/${photo}.webp" alt="" width="74" height="74">
    <div class="link-body"><div class="tagline">${tag}</div><h3>${esc(title)}</h3><p class="muted">${meta}</p>${extra}</div>
    <span class="go">${icon('diagonal', 16)}</span>
  </a>`;
}
function dayCard(r, d) {
  return linkCard({
    href: `#/routine/${r.id}/day/${d.id}`,
    photo: photoFor(d.name, d.exercises),
    tag: `${FOCUS_LABEL[focusOf(d.exercises)]}${d.weekday ? ' · ' + d.weekday.slice(0, 3) : ''}`,
    title: d.name,
    meta: dayMeta(d),
  });
}

// The workout the Today tab and "Today's plan" card are about.
function todaysPlan() {
  const r = routineById(S.activeRoutineId);
  const d = r && nextDayFor(r);
  if (!d) return { r, d: null };
  const scheduled = d.weekday === todayWeekday();
  const done = S.sessions.some((s) => s.finishedAt && s.date === todayISO() && s.dayId === d.id);
  const label = done ? 'Done today' : scheduled || (!d.weekday && !trainedOn(todayISO())) ? 'Today’s workout' : d.weekday ? `Up next · ${d.weekday}` : 'Up next';
  return { r, d, done, scheduled, label };
}

// ------------------------------------------------------ streak + week

function finishedSessions() {
  return S.sessions.filter((s) => s.finishedAt && s.id !== S.activeId);
}
function trainedOn(date) {
  return finishedSessions().some((s) => s.date === date);
}
// Weekdays (Mon = 0) a routine trains on; null when its days aren't tied to any.
function scheduleOf(r) {
  const days = (r ? r.days : []).filter((d) => d.weekday).map((d) => WEEKDAYS.indexOf(d.weekday));
  return days.length ? new Set(days) : null;
}
function currentStreak() {
  const act = routineById(S.activeRoutineId);
  return countStreak(finishedSessions(), todayISO(), (date, prev) => {
    // Since the active routine began, judge by its schedule; before that, by
    // the routine being followed. With no weekdays set, every day counts.
    const followed = act && act.cycleStart && date >= act.cycleStart ? act : routineById(prev.routineId) || act;
    const sched = scheduleOf(followed);
    return sched ? sched.has(weekdayIndex(date)) : true;
  });
}
function weeklyGoal() {
  if (S.settings.goal >= 1) return S.settings.goal;
  const r = routineById(S.activeRoutineId);
  return r && r.days.length ? Math.min(7, scheduleOf(r)?.size || r.days.length) : 4;
}

function weekCard(onToday) {
  const today = todayISO();
  const monday = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const list = finishedSessions().filter((s) => s.date >= days[0] && s.date <= days[6]);
  const goal = weeklyGoal();
  const left = goal - list.length;
  const chosen = days.includes(S.weekDay) ? S.weekDay : today;
  const picked = list.filter((s) => s.date === chosen);
  return `<div class="card week">
    <div class="week-goal">
      <div class="ring">
        <svg width="66" height="66" viewBox="0 0 66 66" aria-hidden="true">
          <circle cx="33" cy="33" r="28" fill="none" stroke="var(--line)" stroke-width="5"/>
          ${list.length ? `<circle cx="33" cy="33" r="28" fill="none" stroke="var(--accent)" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="${Math.min(100, (list.length / goal) * 100)} 100"/>` : ''}
        </svg>
        <span><b>${list.length}</b><small>/${goal}</small></span>
      </div>
      <div><b>Weekly goal</b><p class="muted">${left <= 0 ? 'Goal complete. Nice work!' : `${plural(left, 'workout')} to go this week`}</p></div>
    </div>
    <div class="week-days">
      ${days.map((d) => {
        const done = list.some((s) => s.date === d);
        return `<button data-act="week-day" data-d="${d}" aria-pressed="${d === chosen}" aria-label="${fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' })}${done ? ', workout completed' : ''}">
          <span>${fmtDate(d, { weekday: 'short' }).slice(0, 2)}</span><span class="num ${done ? 'done' : ''}">${done ? icon('check', 13) : +d.slice(8)}</span></button>`;
      }).join('')}
    </div>
    <p class="week-note muted">${fmtDate(chosen, { weekday: 'long', month: 'short', day: 'numeric' })}: ${picked.length ? picked.map((s) => `<a href="#/session/${s.id}">${esc(s.dayName)}</a>`).join(', ') : 'No workouts logged'}</p>
    ${onToday ? `<a class="week-more" href="#/progress">View progress ${icon('arrow', 16)}</a>` : ''}
  </div>`;
}

// ------------------------------------------------------------- home

function fmtEdited(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d) / 864e5);
  const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  if (days < 1 && new Date().toDateString() === d.toDateString()) return `today, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  return date;
}

// ---- active routine + week limit
// Only one routine is active at a time (meta "activeRoutineId").
// r.durationWeeks: program length in weeks (null = no limit).
// r.cycleStart: YYYY-MM-DD the active run began — set by "Start routine",
// set to today again by "Restart week count".
// Changing durationWeeks never touches cycleStart; the status is recomputed.
function isActiveRoutine(r) {
  return !!r && r.id === S.activeRoutineId;
}
function weekLimit(r) {
  const n = Math.floor(Number(r.durationWeeks));
  return n >= 1 ? n : null;
}

function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5);
}

function routineProgress(r) {
  const limit = weekLimit(r);
  if (!isActiveRoutine(r) || !r.cycleStart) return { started: false, limit, week: 0, over: false };
  const week = Math.floor(Math.max(0, daysBetween(r.cycleStart, todayISO())) / 7) + 1;
  return { started: true, limit, week, over: limit != null && week > limit };
}

function limitTag(r) {
  const p = routineProgress(r);
  if (p.over) return `<span class="tag over">Over ${p.limit}-week limit · week ${p.week}</span>`;
  if (p.started && p.limit) return `<span class="tag">Week ${p.week} of ${p.limit}</span>`;
  if (p.started) return `<span class="tag">Week ${p.week}</span>`;
  if (p.limit) return `<span class="tag">${p.limit} weeks</span>`;
  return '';
}

function limitStatus(r) {
  const p = routineProgress(r);
  const since = r.cycleStart ? fmtDate(r.cycleStart, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  if (!p.started) return `Set this as your active routine to see its workouts on the Today tab. Week 1 starts today.${p.limit ? '' : ' No week limit.'}`;
  if (p.over) return `<b class="over-text">Past the ${p.limit}-week limit</b> — week ${p.week} since ${since}. You can keep using it, or restart the week count.`;
  if (p.limit) return `Week ${p.week} of ${p.limit} — started ${since}.`;
  return `Week ${p.week} — started ${since}. No week limit.`;
}

function heroCard({ pill, title, meta, button }) {
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  const size = title.length <= 18 && longest <= 10 ? '' : title.length <= 32 && longest <= 13 ? 'mid' : 'long';
  return `<section class="hero">
    <img src="images/hero.webp" alt="">
    <div class="hero-body">
      <p class="pill"><i></i>${esc(pill)}</p>
      <h2 class="${size}">${esc(title)}</h2>
      ${meta}
      ${button}
    </div>
  </section>`;
}
function heroMeta(d) {
  const m = estimateMinutes(d);
  return `<div class="hero-meta">
    ${m ? `<span>${icon('clock', 16)}~${m} min</span>` : ''}
    <span>${icon('layers', 16)}${plural(d.exercises.length, 'exercise')}</span>
    <span>${icon('chart', 16)}${FOCUS_LABEL[focusOf(d.exercises)]}</span>
  </div>`;
}

function viewToday() {
  const a = active();
  const { r, d, done, scheduled, label } = todaysPlan();
  let lede;
  let hero;
  if (a) {
    lede = 'Pick up where you left off.';
    hero = heroCard({
      pill: 'In progress',
      title: a.dayName || 'Workout',
      meta: `<div class="hero-meta"><span>${icon('layers', 16)}${a.entries.filter(entryDone).length} of ${plural(a.entries.length, 'exercise')} done</span></div>`,
      button: `<a class="btn" href="#/workout">${icon('play', 16)} Resume Workout ${icon('arrow', 17)}</a>`,
    });
  } else if (d) {
    lede = done ? 'Today’s workout is done. Nice work.' : !scheduled && d.weekday ? 'Rest day. Here’s what’s next.' : 'Your next workout is ready.';
    hero = heroCard({
      pill: label,
      title: d.name,
      meta: heroMeta(d),
      button: `<button class="btn" data-act="start" data-r="${r.id}" data-d="${d.id}">${icon('play', 16)} ${done ? 'Start Again' : 'Start Workout'} ${icon('arrow', 17)}</button>`,
    });
  } else {
    lede = r ? 'Your active routine has no days yet.' : S.routines.length ? 'Choose the routine you want to follow.' : 'Add your first routine to begin.';
    hero = heroCard({
      pill: r ? r.name : 'No active routine',
      title: r ? 'Add a day' : S.routines.length ? 'Pick your routine' : 'Get started',
      meta: `<p class="hero-text">${r ? 'Add a workout day to this routine and it will show up here.' : 'Set a routine as active and its workouts will show up here.'}</p>`,
      button: `<a class="btn" href="${r ? '#/routine/' + r.id : '#/workouts'}">${r ? 'Open Routine' : 'Go to Workouts'} ${icon('arrow', 17)}</a>`,
    });
  }
  const others = r ? r.days.filter((x) => x !== d || a) : [];
  return `
    <header class="page-head today">
      <p class="eyebrow">${icon('calendar', 16)}${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <h1>Let’s get to work<span class="dot">.</span></h1>
      <p class="lede">${lede}</p>
    </header>
    ${hero}
    <div class="section-head"><h2>Explore workouts</h2><a class="text-link" href="#/workouts">View all ${icon('arrow', 16)}</a></div>
    ${others.length ? others.map((x) => dayCard(r, x)).join('')
      : S.routines.length ? S.routines.filter((x) => x !== r).slice(0, 4).map(routineCard).join('') || '<p class="muted">No other workouts in this routine.</p>'
      : '<p class="muted">Your workouts will show up here.</p>'}
    <div class="section-head"><h2>This week</h2></div>
    ${weekCard(true)}
  `;
}

// -------------------------------------------------------- workouts tab

function routineCard(r) {
  const on = isActiveRoutine(r);
  const all = r.days.flatMap((d) => d.exercises);
  return linkCard({
    href: `#/routine/${r.id}`,
    photo: photoFor(r.name, all),
    tag: on ? 'Active routine' : FOCUS_LABEL[focusOf(all)],
    title: r.name,
    meta: `${plural(r.days.length, 'day')} · ${plural(all.length, 'exercise')}`,
    extra: limitTag(r),
    cls: on ? 'active-routine' : '',
  });
}

function planCard() {
  const a = active();
  const { r, d, label, done } = todaysPlan();
  if (!a && !d) return '';
  const n = a ? a.entries.filter(entryDone).length : 0;
  return `<section class="card accent-card">
    <div class="plan-top">
      <div><p class="eyebrow">${a ? 'In progress' : esc(label)}</p>
        <h2>${esc(a ? a.dayName : d.name)}</h2>
        <p class="muted">${a ? `${n} of ${plural(a.entries.length, 'exercise')} complete` : `${esc(r.name)} · ${dayMeta(d)}`}</p></div>
      <span class="tile">${icon('dumbbell')}</span>
    </div>
    ${a ? `<progress aria-label="Exercises completed" value="${n}" max="${a.entries.length || 1}"></progress>
      <a class="btn wide" href="#/workout">${icon('play', 16)} Resume Workout</a>`
      : `<button class="btn wide" data-act="start" data-r="${r.id}" data-d="${d.id}">${icon('play', 16)} ${done ? 'Start Again' : 'Start Workout'}</button>`}
  </section>`;
}

function viewWorkouts() {
  const list = [...S.routines].sort((a, b) => (isActiveRoutine(b) - isActiveRoutine(a)) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return `
    ${pageHead('Training library', 'Workouts')}
    ${planCard()}
    <div class="section-head"><h2>Routines</h2><button class="text-link" data-act="new-routine">+ New routine</button></div>
    ${list.length ? list.map(routineCard).join('') : `
      <div class="card">
        <p class="muted">No routines yet. Create one, import a JSON routine, or load the sample to look around.</p>
        <div class="row"><button class="btn" data-act="new-routine">New routine</button><button class="btn ghost" data-act="load-sample">Load sample</button></div>
      </div>`}
    <div class="row wrap">
      <a class="btn ghost" href="#/settings">Import routine</a>
      ${active() ? '' : '<button class="btn ghost" data-act="start-empty">Start empty workout</button>'}
    </div>
  `;
}

// ---------------------------------------------------------- routine

function viewRoutine(id) {
  const r = routineById(id);
  if (!r) return notFound();
  const on = isActiveRoutine(r);
  scopes.routine = {
    obj: r,
    save: () => {
      saveRoutine(r);
      document.getElementById('limit-status').innerHTML = limitStatus(r);
      document.getElementById('page-title').textContent = r.name;
    },
  };
  return `
    ${backLink('#/workouts', 'Workouts')}
    ${pageHead(on ? 'Active routine' : 'Routine', r.name, esc(r.description))}
    <section class="card ${on ? 'accent-card' : ''}">
      <p class="status" id="limit-status">${limitStatus(r)}</p>
      ${on
        ? `<div class="row wrap"><button class="btn small ghost" data-act="routine-reset" data-r="${r.id}">Restart week count</button>
           <button class="btn small ghost danger-text" data-act="routine-end" data-r="${r.id}">Stop following</button></div>`
        : `<button class="btn wide" data-act="routine-activate" data-r="${r.id}">${icon('check', 17)} Set as Active Routine</button>`}
    </section>
    <div class="section-head"><h2>Workout days</h2><button class="text-link" data-act="add-day" data-r="${r.id}">+ Add day</button></div>
    ${r.days.length === 0 ? '<p class="muted">No days yet.</p>' : ''}
    ${r.days.map((d, i) => `
      <div class="card">
        <a class="card-link" href="#/routine/${r.id}/day/${d.id}">
          <div class="tagline">${d.weekday ? esc(d.weekday) : `Day ${i + 1}`}</div>
          <div class="card-title big">${esc(d.name)} <span class="chev">${icon('diagonal', 16)}</span></div>
          <p class="muted">${dayMeta(d)}</p>
          <ul class="ex-list">${d.exercises.map((ex) => `<li><b>${esc(ex.name)}</b><span class="muted">${esc(exerciseSummary(ex, r.unit))}</span></li>`).join('') || '<li class="muted">No exercises yet. Tap to add some.</li>'}</ul>
        </a>
        <div class="row">
          <button class="btn small" data-act="start" data-r="${r.id}" data-d="${d.id}">${icon('play', 14)} Start</button>
          <span class="grow"></span>
          <button class="icon" aria-label="Move up" data-act="day-up" data-r="${r.id}" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="icon" aria-label="Move down" data-act="day-down" data-r="${r.id}" data-i="${i}" ${i === r.days.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="btn small ghost" data-act="day-dup" data-r="${r.id}" data-i="${i}">Copy</button>
          <button class="btn small ghost danger-text" data-act="day-del" data-r="${r.id}" data-i="${i}">Delete</button>
        </div>
      </div>`).join('')}
    <details class="card group" ${r.name === 'New routine' ? 'open' : ''}>
      <summary><div class="card-title big">Edit routine</div><div class="muted">Name, week limit, unit, export</div></summary>
      <label>Name<input data-bind="routine:name" value="${esc(r.name)}"></label>
      <label>Description<textarea data-bind="routine:description" rows="2">${esc(r.description)}</textarea></label>
      <label>Week limit (blank = no limit)
        <input data-bind="routine:durationWeeks" data-num inputmode="numeric" placeholder="∞" value="${weekLimit(r) ?? ''}">
      </label>
      <label>Weight unit
        <select data-bind="routine:unit">
          <option value="lb" ${r.unit === 'lb' ? 'selected' : ''}>lb</option>
          <option value="kg" ${r.unit === 'kg' ? 'selected' : ''}>kg</option>
        </select>
      </label>
      <div class="row wrap">
        <button class="btn small ghost" data-act="routine-export" data-r="${r.id}">Export JSON</button>
        <button class="btn small ghost" data-act="routine-copy" data-r="${r.id}">Copy JSON</button>
        <button class="btn small ghost" data-act="routine-dup" data-r="${r.id}">Duplicate</button>
        <button class="btn small ghost danger-text" data-act="routine-del" data-r="${r.id}">Delete routine</button>
      </div>
      <p class="hint">Last modified ${fmtEdited(r.updatedAt)}</p>
    </details>
  `;
}

// -------------------------------------------------------------- day

function viewDay(rid, did) {
  const r = routineById(rid);
  const d = r && r.days.find((x) => x.id === did);
  if (!d) return notFound();
  scopes.day = { obj: d, save: () => { saveRoutine(r); document.getElementById('page-title').textContent = d.name; } };
  return `
    ${backLink('#/routine/' + r.id, r.name)}
    ${pageHead(d.weekday || 'Workout day', d.name, dayMeta(d))}
    <button class="btn wide" data-act="start" data-r="${r.id}" data-d="${d.id}">${icon('play', 16)} Start Workout</button>
    <div class="section-head"><h2>Day details</h2></div>
    <div class="card">
      <label>Day name<input data-bind="day:name" value="${esc(d.name)}"></label>
      <label>Day of the week
        <select data-bind="day:weekday">
          <option value="" ${!d.weekday ? 'selected' : ''}>Any day</option>
          ${WEEKDAYS.map((w) => `<option value="${w}" ${d.weekday === w ? 'selected' : ''}>${w}</option>`).join('')}
        </select>
      </label>
      <label>Notes<textarea data-bind="day:notes" rows="2">${esc(d.notes)}</textarea></label>
    </div>
    <div class="section-head"><h2>Exercises</h2><button class="btn small" data-act="ex-add" data-r="${r.id}" data-d="${d.id}">+ Exercise</button></div>
    ${d.exercises.length === 0 ? '<p class="muted">No exercises yet. Add strength, HIIT, endurance, or stretch work in any order.</p>' : ''}
    ${d.exercises.map((ex, i) => `
      <div class="card">
        <div class="card-title">${typeBadge(ex)} ${esc(ex.name)}</div>
        <div class="muted">${esc(equipmentName(ex.equipment))}</div>
        ${exerciseMedia(ex)}
        ${ex.type === 'stretch'
          ? `<table class="sets mini-table"><tr><th>#</th><th>Hold</th></tr>${ex.sets.map((x, k) => `<tr><td>${k + 1}</td><td>${x.holdSeconds ?? '–'} s</td></tr>`).join('')}</table>`
          : ex.type === 'strength'
          ? `<table class="sets mini-table"><tr><th>#</th><th>Weight</th><th>Reps</th><th>RPE</th></tr>${ex.sets.map((s, k) => `<tr><td>${k + 1}</td><td>${s.weight != null ? fmtNum(s.weight) + ' ' + r.unit : 'BW'}</td><td>${s.reps ?? '–'}</td><td>${s.rpe ?? '–'}</td></tr>`).join('')}</table>${ex.restSeconds ? `<div class="muted">Rest ${fmtSeconds(ex.restSeconds)}</div>` : ''}`
          : ex.cardioType === 'hiit'
            ? `<div>${ex.rounds} rounds · ${fmtSeconds(ex.workSeconds)} high / ${fmtSeconds(ex.restSeconds)} rest</div>`
            : `<div>${fmtNum(ex.durationMinutes)} min · ${esc(hrZoneLabel(ex.hrZone, S.settings.maxHR))}</div>`}
        ${ex.notes ? `<div class="notes">${esc(ex.notes)}</div>` : ''}
        <div class="row">
          <button class="btn small" data-act="ex-edit" data-r="${r.id}" data-d="${d.id}" data-i="${i}">Edit</button>
          <button class="btn small ghost" data-act="ex-up" data-r="${r.id}" data-d="${d.id}" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="btn small ghost" data-act="ex-down" data-r="${r.id}" data-d="${d.id}" data-i="${i}" ${i === d.exercises.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="btn small ghost" data-act="ex-dup" data-r="${r.id}" data-d="${d.id}" data-i="${i}">Duplicate</button>
          <button class="btn small ghost danger-text" data-act="ex-del" data-r="${r.id}" data-d="${d.id}" data-i="${i}">Delete</button>
        </div>
      </div>`).join('')}
  `;
}

// ------------------------------------------------- exercise editor sheet

function newExercise(kind) {
  if (kind === 'stretch') return { id: uid(), type: 'stretch', name: '', equipment: 'bodyweight', notes: '', sets: [{ holdSeconds: 30 }, { holdSeconds: 30 }] };
  if (kind === 'hiit') return { id: uid(), type: 'cardio', cardioType: 'hiit', name: '', equipment: 'stationary_bike', notes: '', workSeconds: 30, restSeconds: 60, rounds: 8 };
  if (kind === 'endurance') return { id: uid(), type: 'cardio', cardioType: 'endurance', name: '', equipment: 'treadmill', notes: '', hrZone: 2, durationMinutes: 30 };
  return { id: uid(), type: 'strength', name: '', equipment: 'barbell', notes: '', restSeconds: 120, sets: [{ weight: null, reps: 8, rpe: 8 }, { weight: null, reps: 8, rpe: 8 }, { weight: null, reps: 8, rpe: 8 }] };
}
function kindOf(ex) {
  return ex.type === 'cardio' ? ex.cardioType : ex.type;
}

function openSheet(draft, unit, onSave, title) {
  S.draft = draft;
  S.sheet = { onSave, unit, title };
  renderSheet();
}
function closeSheet() {
  S.draft = null;
  S.sheet = null;
  document.getElementById('sheet').innerHTML = '';
  document.body.classList.remove('sheet-open');
  render(); // restore page scopes
}

function renderSheet() {
  const ex = S.draft;
  const { unit, title } = S.sheet;
  scopes.draft = { obj: ex, rerender: renderSheet };
  const kind = kindOf(ex);
  const equip = ex.type === 'strength' ? STRENGTH_EQUIPMENT : ex.type === 'stretch' ? STRETCH_EQUIPMENT : CARDIO_EQUIPMENT;
  const known = equip.some((e) => e.id === ex.equipment);
  const suggestions = ex.type === 'cardio' ? [] : equip.find((e) => e.id === ex.equipment)?.exercises || [];
  let body = '';
  if (kind === 'strength') {
    body = `
      <div class="sub">Sets — each row is one round</div>
      <table class="sets edit">
        <tr><th>#</th><th>Weight (${unit})</th><th>Reps</th><th>RPE</th><th></th></tr>
        ${ex.sets.map((s, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><input data-bind="draft:sets.${i}.weight" data-num inputmode="decimal" placeholder="BW" value="${s.weight ?? ''}"></td>
            <td><input data-bind="draft:sets.${i}.reps" data-num inputmode="numeric" value="${s.reps ?? ''}"></td>
            <td><input data-bind="draft:sets.${i}.rpe" data-num inputmode="decimal" placeholder="–" value="${s.rpe ?? ''}"></td>
            <td><button class="icon" data-act="draft-set-del" data-i="${i}" aria-label="Remove set">✕</button></td>
          </tr>`).join('')}
      </table>
      <div class="row"><button class="btn small ghost" data-act="draft-set-add">+ Add set</button></div>
      <label>Rest between sets (seconds)<input data-bind="draft:restSeconds" data-num inputmode="numeric" value="${ex.restSeconds ?? ''}"></label>`;
  } else if (kind === 'stretch') {
    body = `
      <div class="sub">Sets — how long to hold the stretch each set</div>
      <table class="sets edit">
        <tr><th>#</th><th>Hold (seconds)</th><th></th></tr>
        ${ex.sets.map((x, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><input data-bind="draft:sets.${i}.holdSeconds" data-num inputmode="numeric" value="${x.holdSeconds ?? ''}"></td>
            <td><button class="icon" data-act="draft-set-del" data-i="${i}" aria-label="Remove set">✕</button></td>
          </tr>`).join('')}
      </table>
      <div class="row"><button class="btn small ghost" data-act="draft-set-add">+ Add set</button></div>`;
  } else if (kind === 'hiit') {
    body = `
      <div class="grid3">
        <label>High (sec)<input data-bind="draft:workSeconds" data-num inputmode="numeric" value="${ex.workSeconds ?? ''}"></label>
        <label>Rest (sec)<input data-bind="draft:restSeconds" data-num inputmode="numeric" value="${ex.restSeconds ?? ''}"></label>
        <label>Rounds<input data-bind="draft:rounds" data-num inputmode="numeric" value="${ex.rounds ?? ''}"></label>
      </div>`;
  } else {
    body = `
      <label>Target heart-rate zone
        <select data-bind="draft:hrZone" data-num>
          ${HR_ZONES.map((z) => `<option value="${z.zone}" ${Number(ex.hrZone) === z.zone ? 'selected' : ''}>${esc(hrZoneLabel(z.zone, S.settings.maxHR))}</option>`).join('')}
        </select>
      </label>
      <label>Duration (minutes)<input data-bind="draft:durationMinutes" data-num inputmode="decimal" value="${ex.durationMinutes ?? ''}"></label>`;
  }
  document.body.classList.add('sheet-open');
  document.getElementById('sheet').innerHTML = `
    <div class="sheet-backdrop" data-act="sheet-cancel"></div>
    <div class="sheet-panel">
      <div class="sheet-head">
        <button class="btn small ghost" data-act="sheet-cancel">Cancel</button>
        <b>${esc(title)}</b>
        <button class="btn small" data-act="sheet-save">Save</button>
      </div>
      <div class="seg">
        ${[['strength', 'Strength'], ['hiit', 'HIIT'], ['endurance', 'Endurance'], ['stretch', 'Stretch']].map(([k, label]) => `<button data-act="draft-kind" data-k="${k}" class="${k === kind ? 'on' : ''}">${label}</button>`).join('')}
      </div>
      <label>Equipment
        <select data-bind="draft:equipment" data-rerender>
          ${equip.map((e) => `<option value="${e.id}" ${e.id === ex.equipment ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}
          ${!known ? `<option value="${esc(ex.equipment)}" selected>${esc(equipmentName(ex.equipment))}</option>` : ''}
        </select>
      </label>
      <label>Exercise name
        <input data-bind="draft:name" value="${esc(ex.name)}" list="ex-suggest" placeholder="${ex.type === 'strength' ? 'e.g. Bench Press' : ex.type === 'stretch' ? 'e.g. Hamstring Stretch' : 'e.g. Bike Sprints'}" autocomplete="off">
        <datalist id="ex-suggest">${suggestions.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      </label>
      ${suggestions.length ? `<div class="chips">${suggestions.map((n) => `<button class="chip ${n === ex.name ? 'on' : ''}" data-act="draft-name" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
      ${body}
      <label>Notes<textarea data-bind="draft:notes" rows="2" placeholder="Cues, tempo, incline, resistance level…">${esc(ex.notes)}</textarea></label>
    </div>`;
}

function validateDraft(ex) {
  if (!ex.name || !ex.name.trim()) return 'Give the exercise a name.';
  if ((ex.type === 'strength' || ex.type === 'stretch') && ex.sets.length === 0) return 'Add at least one set.';
  if (ex.type === 'stretch' && ex.sets.some((x) => !(x.holdSeconds > 0))) return 'Give every set a hold time.';
  if (ex.cardioType === 'hiit' && (!(ex.workSeconds > 0) || !(ex.rounds >= 1) || ex.restSeconds == null)) return 'Fill in high time, rest time, and rounds.';
  if (ex.cardioType === 'endurance' && !(ex.durationMinutes > 0)) return 'Fill in a duration.';
  return null;
}

// ------------------------------------------------------------ workouts

function lastPerformance(name, type, excludeId) {
  const key = name.trim().toLowerCase();
  for (const s of S.sessions) {
    if (s.id === excludeId || !s.finishedAt) continue;
    const e = s.entries.find((x) => x.name.trim().toLowerCase() === key && x.type === type && entryLogged(x));
    if (e) return { session: s, entry: e };
  }
  return null;
}

function entryFromExercise(ex, excludeId) {
  const base = { id: uid(), exerciseId: ex.id, type: ex.type, name: ex.name, equipment: ex.equipment, notes: ex.notes || '' };
  if (ex.type === 'strength') {
    // Suggestions (shown faintly, used if you tick a set without typing):
    // weight comes from what you actually lifted for that set last time,
    // reps/RPE from the routine's plan; each falls back to the other source.
    const last = lastPerformance(ex.name, 'strength', excludeId);
    const lastSets = last ? loggedSets(last.entry) : [];
    return {
      ...base,
      restSeconds: ex.restSeconds ?? null,
      sets: ex.sets.map((t, i) => {
        const prev = lastSets[i] || lastSets[lastSets.length - 1] || null;
        return {
          weight: null,
          reps: null,
          rpe: null,
          done: false,
          target: { weight: t.weight ?? null, reps: t.reps ?? null, rpe: t.rpe ?? null },
          suggest: {
            weight: prev?.weight ?? t.weight ?? null,
            reps: t.reps ?? prev?.reps ?? null,
            rpe: t.rpe ?? prev?.rpe ?? null,
          },
        };
      }),
    };
  }
  if (ex.type === 'stretch') {
    // Hold time: the routine's plan, falling back to what you held last time.
    const last = lastPerformance(ex.name, 'stretch', excludeId);
    const lastSets = last ? loggedSets(last.entry) : [];
    return {
      ...base,
      sets: ex.sets.map((t, i) => {
        const prev = lastSets[i] || lastSets[lastSets.length - 1] || null;
        return { holdSeconds: null, done: false, target: { holdSeconds: t.holdSeconds ?? null }, suggest: { holdSeconds: t.holdSeconds ?? prev?.holdSeconds ?? null } };
      }),
    };
  }
  if (ex.cardioType === 'hiit') {
    return { ...base, cardioType: 'hiit', target: { workSeconds: ex.workSeconds, restSeconds: ex.restSeconds, rounds: ex.rounds }, roundsCompleted: null, avgHR: null, done: false };
  }
  return { ...base, cardioType: 'endurance', target: { hrZone: ex.hrZone, durationMinutes: ex.durationMinutes }, durationMinutes: null, avgHR: null, distance: null, done: false };
}

async function startWorkout(routineId, dayId) {
  if (S.activeId) {
    // Another workout is already active — close it out (same as tapping
    // Finish) and start the new one right away, no confirmation needed.
    const prev = active();
    await setActive(null);
    if (prev) {
      const saved = await finalizeSession(prev);
      if (saved) toast(`Finished "${prev.dayName || 'previous workout'}" automatically`);
    }
  }
  const r = routineById(routineId);
  const d = r ? r.days.find((x) => x.id === dayId) : null;
  const id = uid();
  const s = {
    id,
    routineId: r ? r.id : null,
    routineName: r ? r.name : 'Freestyle',
    dayId: d ? d.id : null,
    dayName: d ? d.name : 'Workout',
    unit: unitOf(r),
    date: todayISO(),
    startedAt: new Date().toISOString(),
    finishedAt: null,
    notes: '',
    entries: d ? d.exercises.map((ex) => entryFromExercise(ex, id)) : [],
  };
  S.sessions.unshift(s);
  await saveSession(s, true);
  await setActive(id);
  go('workout');
}

// Only completed work is saved: unticked sets and cardio not marked done
// are dropped. A workout with nothing completed isn't saved at all.
// Returns true if the session was saved to history, false if it was discarded
// for having nothing logged. Does not touch S.activeId or navigate — callers
// (the explicit Finish action, auto-closing an abandoned workout, etc.)
// handle that themselves.
async function finalizeSession(s) {
  for (const e of s.entries) if (hasSets(e)) e.sets = e.sets.filter((x) => x.done);
  s.entries = s.entries.filter(entryLogged);
  if (!s.entries.length) {
    S.sessions = S.sessions.filter((x) => x.id !== s.id);
    await db.del('sessions', s.id);
    return false;
  }
  s.finishedAt = new Date().toISOString();
  await saveSession(s, true);
  return true;
}

async function finishWorkout(navigate = true) {
  const s = active();
  if (!s) return;
  await setActive(null);
  const saved = await finalizeSession(s);
  if (navigate) {
    if (saved) {
      toast('Workout saved 💪');
      go('session/' + s.id);
    } else {
      toast('Nothing was marked complete — workout not saved');
      go('');
    }
  }
}

function viewWorkout(id) {
  const s = id ? sessionById(id) : null;
  if (!s) {
    return `
      ${backLink('#/', 'Today')}
      ${pageHead('Workout log', 'Workout', 'No workout in progress.')}
      ${planCard()}
      <div class="row"><a class="btn ghost" href="#/workouts">Browse workouts</a><button class="btn ghost" data-act="start-empty">Start empty workout</button></div>`;
  }
  const isLive = s.id === S.activeId;
  scopes.session = { obj: s, save: () => saveSession(s) };
  const u = unitOf(s);
  const doneCount = s.entries.filter(entryDone).length;
  return `
    <div class="log-bar ${isLive ? 'workout-live' : ''}">
      ${isLive ? backLink('#/', 'Today') : backLink('#/progress', 'Progress')}
      ${isLive && s.startedAt ? `<span class="workout-elapsed" id="workout-elapsed" data-started="${esc(s.startedAt)}">${fmtElapsed((Date.now() - new Date(s.startedAt).getTime()) / 1000)}</span>` : ''}
    </div>
    ${pageHead(isLive ? 'In progress' : 'Completed workout', s.dayName || 'Workout', esc(s.routineName))}
    <div class="card log-meta">
      <label class="inline">Date <input type="date" data-bind="session:date" value="${esc(s.date)}"></label>
      <span class="muted" id="done-count">${doneCount}/${s.entries.length} done</span>
    </div>
    ${s.entries.map((e, i) => entryCard(s, e, i, u)).join('')}
    <div class="row"><button class="btn ghost" data-act="w-add" data-s="${s.id}">+ Add exercise</button></div>
    <label>Workout notes<textarea data-bind="session:notes" rows="3" placeholder="How did it feel?">${esc(s.notes)}</textarea></label>
    <div class="row">
      ${isLive
        ? `<button class="btn big" data-act="w-finish">Finish workout</button><button class="btn ghost danger-text" data-act="w-discard" data-s="${s.id}">Discard</button>`
        : `<button class="btn ghost danger-text" data-act="w-delete" data-s="${s.id}">Delete workout</button>`}
    </div>
  `;
}

// Strength and stretch entries are lists of sets; cardio is a single entry.
// Per type: the fields a set has, and the one it can't be logged without.
const SET_FIELDS = { strength: ['weight', 'reps', 'rpe'], stretch: ['holdSeconds'] };
const SET_REQUIRED = { strength: 'reps', stretch: 'holdSeconds' };
function hasSets(e) {
  return e.type === 'strength' || e.type === 'stretch';
}

// Only sets ticked ✓ count as performed (history, last time, progress).
function loggedSets(e) {
  return e.sets.filter((x) => x.done && x[SET_REQUIRED[e.type]] != null);
}

function entryLogged(e) {
  return hasSets(e) ? loggedSets(e).length > 0 : !!e.done;
}

const BODYWEIGHT_EQUIPMENT = ['bodyweight', 'pullup_bar', 'dip_station'];
function suggestOf(x) {
  return x.suggest || x.target || {};
}

function entryDone(e) {
  return hasSets(e) ? e.sets.length > 0 && e.sets.every((x) => x.done) : !!e.done;
}

function entryCard(s, e, i, u) {
  const p = `session:entries.${i}`;
  const last = lastPerformance(e.name, e.type, s.id);
  let lastLine = '';
  if (last) {
    const le = last.entry;
    let txt;
    if (e.type === 'stretch') txt = loggedSets(le).map((x) => `${x.holdSeconds}s`).join(', ');
    else if (e.type === 'strength') txt = loggedSets(le).map((x) => `${x.weight != null ? fmtNum(x.weight) : 'BW'}×${x.reps}${x.rpe != null ? '@' + fmtNum(x.rpe) : ''}`).join(', ');
    else if (le.cardioType === 'hiit') txt = `${le.roundsCompleted ?? '?'} rounds`;
    else txt = `${le.durationMinutes ?? '?'} min${le.avgHR ? ', ' + le.avgHR + ' bpm' : ''}${le.distance ? ', ' + le.distance : ''}`;
    if (txt) lastLine = `<div class="last">Last (${fmtDate(last.session.date, { month: 'short', day: 'numeric' })}): ${esc(txt)}</div>`;
  }
  const head = `
    <div class="entry-head">
      <div><div class="card-title">${typeBadge(e)} ${esc(e.name)}</div><div class="muted">${esc(equipmentName(e.equipment))}${e.restSeconds ? ' · rest ' + fmtSeconds(e.restSeconds) : ''}</div></div>
      <div class="entry-tools">
        <button class="icon" data-act="w-up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="icon" data-act="w-down" data-i="${i}" ${i === s.entries.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="icon" data-act="w-del" data-i="${i}">✕</button>
      </div>
    </div>
    ${exerciseMedia(e)}
    ${e.notes ? `<div class="notes">${esc(e.notes)}</div>` : ''}
    ${lastLine}`;

  if (e.type === 'strength') {
    const canPlate = BAR_EQUIPMENT.has(e.equipment);
    const plateOpen = canPlate && S.plateOpen.has(e.id);
    return `
      <div class="card entry ${entryDone(e) ? 'done' : ''}" data-unit="${u}">
        ${head}
        <table class="sets edit log">
          <tr><th>#</th><th>${u}</th><th>Reps</th><th>RPE</th><th>✓</th></tr>
          ${e.sets.map((x, k) => {
            const sg = suggestOf(x);
            const bw = BODYWEIGHT_EQUIPMENT.includes(e.equipment) ? 'BW' : '–';
            return `
            <tr class="${x.done ? 'done' : ''}">
              <td>${k + 1}</td>
              <td><input data-bind="${p}.sets.${k}.weight" data-num inputmode="decimal" value="${x.weight ?? ''}" placeholder="${sg.weight != null ? fmtNum(sg.weight) : bw}"></td>
              <td><input data-bind="${p}.sets.${k}.reps" data-num inputmode="numeric" value="${x.reps ?? ''}" placeholder="${sg.reps ?? '–'}"></td>
              <td><input data-bind="${p}.sets.${k}.rpe" data-num inputmode="decimal" value="${x.rpe ?? ''}" placeholder="${sg.rpe != null ? fmtNum(sg.rpe) : '–'}"></td>
              <td><input type="checkbox" class="check" data-act-change="set-done" data-i="${i}" data-k="${k}" data-bind="${p}.sets.${k}.done" ${x.done ? 'checked' : ''}></td>
            </tr>`;
          }).join('')}
        </table>
        <div class="row wrap">
          <button class="btn small ghost" data-act="w-set-add" data-i="${i}">+ Set</button>
          <button class="btn small ghost" data-act="w-set-del" data-i="${i}" ${e.sets.length === 0 ? 'disabled' : ''}>− Set</button>
          ${e.restSeconds ? `<button class="btn small ghost" data-act="rest" data-i="${i}">Rest ${fmtSeconds(e.restSeconds)}</button>` : ''}
          ${canPlate ? `<button class="btn small ghost" data-act="plate-toggle" data-id="${e.id}">Plates</button>` : ''}
        </div>
        ${plateOpen ? renderPlateCalc(e.id, e, u) : ''}
      </div>`;
  }
  if (e.type === 'stretch') {
    return `
      <div class="card entry ${entryDone(e) ? 'done' : ''}">
        ${head}
        <table class="sets edit log stretch">
          <tr><th>#</th><th>Hold (sec)</th><th></th><th>✓</th></tr>
          ${e.sets.map((x, k) => {
            const sg = suggestOf(x);
            return `
            <tr class="${x.done ? 'done' : ''}">
              <td>${k + 1}</td>
              <td><input data-bind="${p}.sets.${k}.holdSeconds" data-num inputmode="numeric" value="${x.holdSeconds ?? ''}" placeholder="${sg.holdSeconds ?? '–'}"></td>
              <td><button class="btn small ghost" data-act="hold-go" data-i="${i}" data-k="${k}">Hold</button></td>
              <td><input type="checkbox" class="check" data-act-change="set-done" data-i="${i}" data-k="${k}" data-bind="${p}.sets.${k}.done" ${x.done ? 'checked' : ''}></td>
            </tr>`;
          }).join('')}
        </table>
        <div class="row">
          <button class="btn small ghost" data-act="w-set-add" data-i="${i}">+ Set</button>
          <button class="btn small ghost" data-act="w-set-del" data-i="${i}" ${e.sets.length === 0 ? 'disabled' : ''}>− Set</button>
        </div>
      </div>`;
  }
  if (e.cardioType === 'hiit') {
    const t = e.target;
    return `
      <div class="card entry ${e.done ? 'done' : ''}">
        ${head}
        <div class="target">Target: <b>${t.rounds}</b> rounds · <b>${fmtSeconds(t.workSeconds)}</b> high / <b>${fmtSeconds(t.restSeconds)}</b> rest</div>
        <div class="row"><button class="btn" data-act="hiit-go" data-i="${i}">${icon('play', 16)} Start interval timer</button></div>
        <div class="grid3">
          <label>Rounds done<input data-bind="${p}.roundsCompleted" data-num inputmode="numeric" value="${e.roundsCompleted ?? ''}" placeholder="${t.rounds}"></label>
          <label>Avg HR<input data-bind="${p}.avgHR" data-num inputmode="numeric" value="${e.avgHR ?? ''}" placeholder="bpm"></label>
          <label class="check-label">Done<input type="checkbox" class="check" data-bind="${p}.done" data-act-change="cardio-done" data-i="${i}" ${e.done ? 'checked' : ''}></label>
        </div>
      </div>`;
  }
  const t = e.target;
  return `
    <div class="card entry ${e.done ? 'done' : ''}">
      ${head}
      <div class="target">Target: <b>${fmtNum(t.durationMinutes)} min</b> · ${esc(hrZoneLabel(t.hrZone, S.settings.maxHR))}</div>
      <div class="row"><button class="btn" data-act="end-go" data-i="${i}">${icon('play', 16)} Start ${fmtNum(t.durationMinutes)}:00 timer</button></div>
      <div class="grid3">
        <label>Minutes<input data-bind="${p}.durationMinutes" data-num inputmode="decimal" value="${e.durationMinutes ?? ''}" placeholder="${fmtNum(t.durationMinutes)}"></label>
        <label>Avg HR<input data-bind="${p}.avgHR" data-num inputmode="numeric" value="${e.avgHR ?? ''}" placeholder="bpm"></label>
        <label>Distance<input data-bind="${p}.distance" value="${esc(e.distance ?? '')}" placeholder="e.g. 5 km"></label>
      </div>
      <label class="check-label row-check">Done<input type="checkbox" class="check" data-bind="${p}.done" data-act-change="cardio-done" data-i="${i}" ${e.done ? 'checked' : ''}></label>
    </div>`;
}

function currentSessionFromRoute() {
  const [view, a] = route();
  if (view === 'workout') return active();
  if (view === 'session') return sessionById(a);
  return null;
}

// -------------------------------------------------------------- history

function sessionStats(s) {
  let volume = 0;
  let sets = 0;
  let cardioMin = 0;
  let stretchSec = 0;
  for (const e of s.entries) {
    if (e.type === 'stretch') {
      for (const x of loggedSets(e)) stretchSec += x.holdSeconds;
    } else if (e.type === 'strength') {
      for (const x of loggedSets(e)) { sets++; volume += (x.weight || 0) * x.reps; }
    } else if (e.cardioType === 'hiit') {
      const r = e.roundsCompleted ?? (e.done ? e.target.rounds : 0);
      cardioMin += (r * (e.target.workSeconds + e.target.restSeconds)) / 60;
    } else {
      cardioMin += e.durationMinutes ?? (e.done ? e.target.durationMinutes : 0);
    }
  }
  const mins = s.finishedAt && s.startedAt ? Math.round((new Date(s.finishedAt) - new Date(s.startedAt)) / 60000) : null;
  return { volume, sets, cardioMin: Math.round(cardioMin), stretchMin: Math.round(stretchSec / 6) / 10, mins };
}

function sessionRow(s) {
  const st = sessionStats(s);
  const bits = [];
  if (st.sets) bits.push(plural(st.sets, 'set'));
  if (st.volume) bits.push(`${Math.round(st.volume).toLocaleString()} ${unitOf(s)}`);
  if (st.cardioMin) bits.push(`${st.cardioMin} min cardio`);
  if (st.stretchMin) bits.push(`${fmtNum(st.stretchMin)} min stretching`);
  if (st.mins) bits.push(`${st.mins} min`);
  return `<a class="hist-row" href="#/session/${s.id}">
      <div><b>${esc(s.dayName)}</b> <span class="muted">· ${fmtDate(s.date)}</span></div>
      <div class="muted small">${bits.join(' · ') || `${s.entries.length} exercise${s.entries.length === 1 ? '' : 's'}`}</div>
      <span class="chev">›</span>
    </a>`;
}

function viewProgress(tab) {
  const list = finishedSessions();
  const n = currentStreak();
  return `
    ${pageHead('Training log', 'Your progress', 'Track your streak, weekly goal, and workout history.')}
    <section class="card accent-card streak">
      <span class="tile">${icon('flame', 25)}</span>
      <p class="eyebrow">Current streak</p>
      <p class="streak-n"><strong>${n}</strong> workout day${n === 1 ? '' : 's'}</p>
      <p class="muted">${n ? 'Workout days in a row. Rest days don’t break it.' : 'Complete a workout to start your streak.'}</p>
    </section>
    ${weekCard(false)}
    <div class="section-head"><h2>Workout history</h2></div>
    ${list.length ? `<div class="seg seg-links">
      <a href="#/progress" class="${tab === 'routines' ? 'on' : ''}">Workouts</a>
      <a href="#/history/exercises" class="${tab === 'exercises' ? 'on' : ''}">Exercises</a>
    </div>${tab === 'exercises' ? historyExercises(list) : historyRoutines(list)}`
      : `<div class="card"><p class="muted">No workouts logged yet. Finish a workout to see it here.</p><a class="text-link" href="#/workouts">Browse workouts ${icon('arrow', 16)}</a></div>`}
  `;
}

// Past workouts grouped by routine, then by week of that routine.
function historyRoutines(list) {
  const groups = new Map();
  for (const s of list) {
    const key = s.routineId || 'name:' + s.routineName;
    if (!groups.has(key)) groups.set(key, { key, name: routineById(s.routineId)?.name || s.routineName || 'Workout', sessions: [] });
    groups.get(key).sessions.push(s); // S.sessions is newest-first
  }
  return [...groups.values()].map((g, gi) => {
    const firstWeek = weekStart(g.sessions[g.sessions.length - 1].date);
    const weeks = new Map();
    for (const s of g.sessions) {
      const w = weekStart(s.date);
      if (!weeks.has(w)) weeks.set(w, []);
      weeks.get(w).push(s);
    }
    const weekNo = (w) => Math.round((new Date(w) - new Date(firstWeek)) / (7 * 864e5)) + 1;
    const oldest = g.sessions[g.sessions.length - 1].date;
    const newest = g.sessions[0].date;
    return `
      <details class="card group" ${gi === 0 ? 'open' : ''}>
        <summary>
          <div class="card-title">${esc(g.name)}</div>
          <div class="muted">${g.sessions.length} workout${g.sessions.length === 1 ? '' : 's'} · ${weeks.size} week${weeks.size === 1 ? '' : 's'} · ${fmtDate(oldest, { month: 'short', day: 'numeric' })}${oldest !== newest ? ' – ' + fmtDate(newest, { month: 'short', day: 'numeric', year: 'numeric' }) : ''}</div>
        </summary>
        ${[...weeks.entries()].map(([w, arr]) => `
          <div class="week-head">Week ${weekNo(w)} <span class="muted">· ${fmtDate(w, { month: 'short', day: 'numeric' })}</span></div>
          ${arr.map(sessionRow).join('')}`).join('')}
      </details>`;
  }).join('');
}

// ------------------------------------------------------------- progress

function e1rm(w, r) {
  if (!w || !r) return 0;
  return r === 1 ? w : w * (1 + r / 30); // Epley
}

// Every logged instance of an exercise (oldest first).
function progressData(name) {
  const key = name.trim().toLowerCase();
  const rows = [];
  for (const s of [...S.sessions].reverse()) {
    if (s.id === S.activeId) continue;
    for (const e of s.entries) {
      if (e.name.trim().toLowerCase() === key && entryLogged(e)) rows.push({ s, e });
    }
  }
  return rows;
}

// One number per session to chart: est. 1RM (or max reps for bodyweight),
// HIIT rounds completed, endurance minutes, or total stretch hold time.
function exerciseSeries(rows) {
  const first = rows[0].e;
  if (first.type === 'stretch') {
    const data = rows.map(({ s, e }) => {
      const sets = loggedSets(e);
      return { s, e, sets, total: sets.reduce((t, x) => t + x.holdSeconds, 0), longest: Math.max(0, ...sets.map((x) => x.holdSeconds)) };
    });
    return { kind: 'stretch', data, values: data.map((d) => d.total), metric: 'Total hold', unit: 's' };
  }
  if (first.type === 'strength') {
    const data = rows.map(({ s, e }) => {
      const sets = loggedSets(e);
      const best = sets.reduce((b, x) => (e1rm(x.weight, x.reps) > e1rm(b?.weight, b?.reps) ? x : b), null);
      return { s, e, sets, best, e1: best ? e1rm(best.weight, best.reps) : 0, vol: sets.reduce((v, x) => v + (x.weight || 0) * x.reps, 0), maxReps: Math.max(0, ...sets.map((x) => x.reps)) };
    });
    const anyWeight = data.some((d) => d.e1 > 0);
    return { kind: 'strength', data, values: data.map((d) => (anyWeight ? d.e1 : d.maxReps)), metric: anyWeight ? 'Est. 1RM' : 'Max reps', unit: anyWeight ? unitOf(rows[rows.length - 1].s) : 'reps', anyWeight };
  }
  if (first.cardioType === 'hiit') {
    return { kind: 'hiit', data: rows, values: rows.map(({ e }) => e.roundsCompleted ?? 0), metric: 'Rounds', unit: 'rounds' };
  }
  return { kind: 'endurance', data: rows, values: rows.map(({ e }) => e.durationMinutes ?? 0), metric: 'Minutes', unit: 'min' };
}

function trend(values) {
  const v = values.filter((x) => x > 0);
  if (v.length < 2) return '';
  const d = Math.round(v[v.length - 1] - v[0]);
  if (d === 0) return '<span class="trend flat">±0</span>';
  return `<span class="trend ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲ +' : '▼ '}${d}</span>`;
}

// Every exercise ever done, one card each, with its progression.
function historyExercises(list) {
  const names = new Map();
  for (const s of list) {
    for (const e of s.entries) {
      if (!entryLogged(e)) continue;
      const k = e.name.trim().toLowerCase();
      if (!names.has(k)) names.set(k, { name: e.name.trim(), e, last: s.date });
    }
  }
  const sections = [
    ['strength', 'Strength'],
    ['hiit', 'Cardio · HIIT'],
    ['endurance', 'Cardio · Endurance'],
    ['stretch', 'Stretch'],
  ];
  return sections.map(([kind, title]) => {
    const items = [...names.values()].filter((x) => kindOf(x.e) === kind);
    if (!items.length) return '';
    return `<div class="section-head"><h2>${title}</h2><span class="muted">${items.length}</span></div>
      ${items.map((x) => {
        const rows = progressData(x.name);
        const ser = exerciseSeries(rows);
        const latest = ser.values[ser.values.length - 1];
        const best = Math.max(0, ...ser.values);
        return `<a class="card card-link ex-card" href="#/progress/${encodeURIComponent(x.name)}">
          <div class="card-title">${esc(x.name)} <span class="chev">›</span></div>
          <div class="muted">${esc(equipmentName(x.e.equipment))} · ${rows.length} session${rows.length === 1 ? '' : 's'} · last ${fmtDate(x.last, { month: 'short', day: 'numeric' })}</div>
          <div class="ex-stats">
            <div><span class="muted small">${ser.metric}</span><b>${latest ? Math.round(latest) : '–'}</b>${latest ? ` <span class="muted small">${ser.unit}</span>` : ''}</div>
            <div><span class="muted small">Best</span><b>${best ? Math.round(best) : '–'}</b></div>
            <div><span class="muted small">Change</span>${trend(ser.values) || '<b>–</b>'}</div>
          </div>
          ${sparkline(ser.values, true)}
        </a>`;
      }).join('')}`;
  }).join('');
}

function sparkline(values, small = false) {
  const pts = values.filter((v) => v > 0);
  if (pts.length < 2) return '';
  const W = 320, H = small ? 44 : 80, pad = 5;
  const min = Math.min(...pts), max = Math.max(...pts);
  const span = max - min || 1;
  const xy = pts.map((v, i) => [pad + (i * (W - 2 * pad)) / (pts.length - 1), H - pad - ((v - min) / span) * (H - 2 * pad)]);
  return `<svg class="spark${small ? ' small' : ''}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${xy.map((p) => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}

function viewProgressExercise(name) {
  const rows = progressData(name);
  if (!rows.length) return notFound();
  const first = rows[0].e;
  const ser = exerciseSeries(rows);
  const day = (s) => fmtDate(s.date, { month: 'short', day: 'numeric', year: '2-digit' });
  let table;
  if (ser.kind === 'stretch') {
    table = `<table class="sets mini-table"><tr><th>Date</th><th>Holds</th><th>Longest</th><th>Total</th></tr>
      ${ser.data.slice().reverse().map((d) => `<tr>
        <td><a href="#/session/${d.s.id}">${day(d.s)}</a></td>
        <td class="small">${d.sets.map((x) => `${x.holdSeconds}s`).join(', ')}</td>
        <td>${d.longest}s</td>
        <td>${d.total}s</td></tr>`).join('')}</table>`;
  } else if (ser.kind === 'strength') {
    table = `<table class="sets mini-table"><tr><th>Date</th><th>Sets (weight×reps@RPE)</th><th>${ser.anyWeight ? 'e1RM' : 'Max'}</th><th>Vol.</th></tr>
      ${ser.data.slice().reverse().map((d) => `<tr>
        <td><a href="#/session/${d.s.id}">${day(d.s)}</a></td>
        <td class="small">${d.sets.map((x) => `${x.weight != null ? fmtNum(x.weight) : 'BW'}×${x.reps}${x.rpe != null ? '@' + fmtNum(x.rpe) : ''}`).join(', ') || '–'}</td>
        <td>${ser.anyWeight ? (d.e1 ? Math.round(d.e1) : '–') : d.maxReps}</td>
        <td>${Math.round(d.vol)}</td></tr>`).join('')}</table>`;
  } else if (ser.kind === 'hiit') {
    table = `<table class="sets mini-table"><tr><th>Date</th><th>Rounds</th><th>Work/Rest</th><th>Avg HR</th></tr>
      ${rows.slice().reverse().map(({ s, e }) => `<tr><td><a href="#/session/${s.id}">${day(s)}</a></td><td>${e.roundsCompleted ?? '–'}/${e.target.rounds}</td><td>${e.target.workSeconds}s/${e.target.restSeconds}s</td><td>${e.avgHR ?? '–'}</td></tr>`).join('')}</table>`;
  } else {
    table = `<table class="sets mini-table"><tr><th>Date</th><th>Min</th><th>Zone</th><th>Avg HR</th><th>Dist.</th></tr>
      ${rows.slice().reverse().map(({ s, e }) => `<tr><td><a href="#/session/${s.id}">${day(s)}</a></td><td>${e.durationMinutes ?? '–'}</td><td>Z${e.target.hrZone}</td><td>${e.avgHR ?? '–'}</td><td>${esc(e.distance ?? '–')}</td></tr>`).join('')}</table>`;
  }
  return `
    ${backLink('#/history/exercises', 'Exercises')}
    ${pageHead('Exercise', name)}
    <div class="card">
      <div class="card-title">${typeBadge(first)}</div>
      <div class="muted">${esc(equipmentName(first.equipment))} · ${rows.length} session${rows.length === 1 ? '' : 's'} · ${ser.metric} ${trend(ser.values)}</div>
      ${sparkline(ser.values)}
      ${table}
    </div>`;
}

// ------------------------------------------------------------- settings

function viewSettings() {
  scopes.settings = { obj: S.settings, save: saveSettings };
  return `
    ${backLink(S.settingsBack, 'Back')}
    ${pageHead('OpenFit', 'Settings & data', 'Manage routines, preferences, and backups.')}

    <div class="card"><h2 class="card-h">Import a routine</h2>
      <textarea id="import-text" rows="6" placeholder='{"format":"openfit-routine","version":1,"routines":[...]}'></textarea>
      <div class="row wrap">
        <button class="btn" data-act="import-paste">Import pasted JSON</button>
        <label class="btn ghost file-btn">Choose file…<input type="file" id="import-file" accept=".json,application/json,text/plain" hidden></label>
      </div>
      ${S.importErrors.length ? `<div class="errors"><b>Couldn't import:</b><ul>${S.importErrors.slice(0, 30).map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
    </div>

    <div class="card"><h2 class="card-h">Make a routine with AI</h2>
      <div class="row wrap">
        <button class="btn" data-act="copy-prompt">Copy AI prompt</button>
        <button class="btn ghost" data-act="copy-example">Copy example JSON</button>
      </div>
    </div>

    <div class="card"><h2 class="card-h">Preferences</h2>
      <label>Default weight unit for new routines
        <select data-bind="settings:unit">
          <option value="lb" ${S.settings.unit === 'lb' ? 'selected' : ''}>lb</option>
          <option value="kg" ${S.settings.unit === 'kg' ? 'selected' : ''}>kg</option>
        </select>
      </label>
      <label>Max heart rate (optional, shows bpm for HR zones)
        <input data-bind="settings:maxHR" data-num inputmode="numeric" value="${S.settings.maxHR ?? ''}" placeholder="e.g. 190">
      </label>
      <label>Weekly workout goal
        <select data-bind="settings:goal" data-num>
          <option value="">Match my active routine</option>
          ${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${S.settings.goal === n ? 'selected' : ''}>${plural(n, 'workout')}</option>`).join('')}
        </select>
      </label>
    </div>

    <div class="card"><h2 class="card-h">Backup</h2>
      <div class="row wrap">
        <button class="btn" data-act="backup">Export full backup</button>
        <label class="btn ghost file-btn">Restore backup…<input type="file" id="restore-file" accept=".json,application/json" hidden></label>
        <button class="btn ghost" data-act="export-routines" ${S.routines.length ? '' : 'disabled'}>Export all routines</button>
      </div>
      <p class="hint" id="storage-info">${plural(S.routines.length, 'routine')} · ${plural(finishedSessions().length, 'workout')} logged</p>
    </div>

    <div class="card"><h2 class="card-h">Danger zone</h2><button class="btn ghost danger-text" data-act="wipe">Erase all data</button></div>
    <p class="hint center">OpenFit · data stays on your device</p>
  `;
}

async function importRoutinesFromText(text) {
  const { routines, errors } = parseRoutineJSON(text);
  S.importErrors = errors;
  if (errors.length || !routines.length) {
    if (!errors.length) S.importErrors = ['No routines found.'];
    render();
    return;
  }
  for (const r of routines) {
    S.routines.push(r);
    await db.put('routines', r);
  }
  S.importErrors = [];
  toast(`Imported ${routines.length} routine${routines.length === 1 ? '' : 's'}`);
  go(routines.length === 1 ? 'routine/' + routines[0].id : 'workouts');
}

async function restoreBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return alert('Not valid JSON: ' + e.message);
  }
  if (!data || data.format !== 'openfit-backup') {
    if (data && (data.format === 'openfit-routine' || data.routines)) return importRoutinesFromText(text);
    return alert('This is not an OpenFit backup file.');
  }
  for (const r of data.routines || []) await db.put('routines', r);
  for (const s of data.sessions || []) await db.put('sessions', s);
  if (data.settings) await db.setMeta('settings', { ...S.settings, ...data.settings });
  if (data.activeRoutineId) await db.setMeta('activeRoutineId', data.activeRoutineId);
  await load();
  toast('Backup restored');
  render();
}

// --------------------------------------------------------------- actions

const actions = {
  async 'new-routine'() {
    const now = new Date().toISOString();
    const r = { id: uid(), name: 'New routine', description: '', unit: S.settings.unit || 'lb', durationWeeks: null, cycleStart: null, days: [{ id: uid(), name: 'Day 1', weekday: null, notes: '', exercises: [] }], createdAt: now, updatedAt: now };
    S.routines.push(r);
    await saveRoutine(r, true);
    go('routine/' + r.id);
  },
  async 'load-sample'() {
    await importRoutinesFromText(JSON.stringify(EXAMPLE));
  },
  start: (b) => startWorkout(b.dataset.r, b.dataset.d),
  'week-day'(b) {
    S.weekDay = b.dataset.d;
    render();
  },
  'start-empty': () => startWorkout(null, null),

  // days
  async 'add-day'(b) {
    const r = routineById(b.dataset.r);
    const d = { id: uid(), name: `Day ${r.days.length + 1}`, weekday: null, notes: '', exercises: [] };
    r.days.push(d);
    await saveRoutine(r, true);
    go(`routine/${r.id}/day/${d.id}`);
  },
  'day-up': (b) => moveItem(routineById(b.dataset.r), routineById(b.dataset.r).days, +b.dataset.i, -1),
  'day-down': (b) => moveItem(routineById(b.dataset.r), routineById(b.dataset.r).days, +b.dataset.i, 1),
  'day-dup'(b) {
    const r = routineById(b.dataset.r);
    const d = clone(r.days[+b.dataset.i]);
    d.id = uid();
    d.name += ' (copy)';
    d.exercises.forEach((x) => (x.id = uid()));
    r.days.splice(+b.dataset.i + 1, 0, d);
    saveRoutine(r, true);
    render();
  },
  'day-del'(b) {
    const r = routineById(b.dataset.r);
    const d = r.days[+b.dataset.i];
    r.days.splice(+b.dataset.i, 1);
    saveRoutine(r, true);
    render();
  },

  // routine
  'routine-export'(b) {
    const r = routineById(b.dataset.r);
    downloadJSON(slug(r.name) + '.openfit.json', exportRoutines([r]));
  },
  async 'routine-copy'(b) {
    const ok = await copyText(JSON.stringify(exportRoutines([routineById(b.dataset.r)]), null, 2));
    toast(ok ? 'Routine JSON copied' : 'Copy failed');
  },
  async 'routine-dup'(b) {
    const { routines } = parseRoutineJSON(JSON.stringify(exportRoutines([routineById(b.dataset.r)])));
    routines[0].name += ' (copy)';
    S.routines.push(routines[0]);
    await saveRoutine(routines[0], true);
    go('routine/' + routines[0].id);
  },
  async 'routine-activate'(b) {
    const r = routineById(b.dataset.r);
    r.cycleStart = todayISO();
    await db.put('routines', clone(r)); // starting isn't an edit: "last modified" stays
    S.activeRoutineId = r.id;
    await db.setMeta('activeRoutineId', r.id);
    toast(`"${r.name}" is now your active routine`);
    showRoute();
  },
  async 'routine-reset'(b) {
    const r = routineById(b.dataset.r);
    r.cycleStart = todayISO();
    await db.put('routines', clone(r));
    toast('Week count restarted');
    render();
  },
  async 'routine-end'(b) {
    const r = routineById(b.dataset.r);
    S.activeRoutineId = null;
    await db.setMeta('activeRoutineId', null);
    toast(`Stopped following "${r.name}"`);
    render();
  },
  async 'routine-del'(b) {
    const r = routineById(b.dataset.r);
    S.routines = S.routines.filter((x) => x !== r);
    await db.del('routines', r.id);
    if (isActiveRoutine(r)) {
      S.activeRoutineId = null;
      await db.setMeta('activeRoutineId', null);
    }
    toast(`Deleted "${r.name}"`);
    go('workouts');
  },

  // exercises in a day
  'ex-add'(b) {
    const r = routineById(b.dataset.r);
    const d = r.days.find((x) => x.id === b.dataset.d);
    openSheet(newExercise('strength'), r.unit, (ex) => { d.exercises.push(ex); saveRoutine(r, true); }, 'Add exercise');
  },
  'ex-edit'(b) {
    const r = routineById(b.dataset.r);
    const d = r.days.find((x) => x.id === b.dataset.d);
    const i = +b.dataset.i;
    openSheet(clone(d.exercises[i]), r.unit, (ex) => { d.exercises[i] = ex; saveRoutine(r, true); }, 'Edit exercise');
  },
  'ex-up': (b) => { const r = routineById(b.dataset.r); moveItem(r, r.days.find((x) => x.id === b.dataset.d).exercises, +b.dataset.i, -1); },
  'ex-down': (b) => { const r = routineById(b.dataset.r); moveItem(r, r.days.find((x) => x.id === b.dataset.d).exercises, +b.dataset.i, 1); },
  'ex-dup'(b) {
    const r = routineById(b.dataset.r);
    const list = r.days.find((x) => x.id === b.dataset.d).exercises;
    const ex = clone(list[+b.dataset.i]);
    ex.id = uid();
    list.splice(+b.dataset.i + 1, 0, ex);
    saveRoutine(r, true);
    render();
  },
  'ex-del'(b) {
    const r = routineById(b.dataset.r);
    const list = r.days.find((x) => x.id === b.dataset.d).exercises;
    list.splice(+b.dataset.i, 1);
    saveRoutine(r, true);
    render();
  },

  // sheet
  'sheet-cancel': () => closeSheet(),
  'sheet-save'() {
    const ex = S.draft;
    ex.name = (ex.name || '').trim();
    const err = validateDraft(ex);
    if (err) return toast(err);
    S.sheet.onSave(ex);
    closeSheet();
  },
  'draft-kind'(b) {
    const k = b.dataset.k;
    if (kindOf(S.draft) === k) return;
    const fresh = newExercise(k);
    fresh.id = S.draft.id;
    fresh.name = S.draft.name;
    fresh.notes = S.draft.notes;
    S.draft = fresh;
    renderSheet();
  },
  'draft-name'(b) {
    S.draft.name = b.dataset.n;
    renderSheet();
  },
  'draft-set-add'() {
    const last = S.draft.sets[S.draft.sets.length - 1];
    S.draft.sets.push(last ? { ...last } : S.draft.type === 'stretch' ? { holdSeconds: 30 } : { weight: null, reps: 8, rpe: 8 });
    renderSheet();
  },
  'draft-set-del'(b) {
    S.draft.sets.splice(+b.dataset.i, 1);
    renderSheet();
  },

  // workout
  'w-add'() {
    const s = currentSessionFromRoute();
    openSheet(newExercise('strength'), unitOf(s), (ex) => { s.entries.push(entryFromExercise(ex, s.id)); saveSession(s, true); }, 'Add to workout');
  },
  'w-up': (b) => moveEntry(+b.dataset.i, -1),
  'w-down': (b) => moveEntry(+b.dataset.i, 1),
  'plate-toggle'(b) {
    const id = b.dataset.id;
    if (S.plateOpen.has(id)) S.plateOpen.delete(id);
    else S.plateOpen.add(id);
    render();
  },
  'w-del'(b) {
    const s = currentSessionFromRoute();
    const e = s.entries[+b.dataset.i];
    s.entries.splice(+b.dataset.i, 1);
    saveSession(s, true);
    render();
  },
  'w-set-add'(b) {
    const s = currentSessionFromRoute();
    const e = s.entries[+b.dataset.i];
    const last = e.sets[e.sets.length - 1];
    const ls = last ? suggestOf(last) : {};
    if (e.type === 'stretch') {
      const h = last ? last.holdSeconds ?? ls.holdSeconds ?? null : null;
      e.sets.push({ holdSeconds: null, done: false, target: { holdSeconds: last?.target?.holdSeconds ?? null }, suggest: { holdSeconds: h } });
      saveSession(s, true);
      render();
      return;
    }
    e.sets.push({
      weight: null, reps: null, rpe: null, done: false,
      target: last ? { ...last.target } : { weight: null, reps: null, rpe: null },
      suggest: last ? { weight: last.weight ?? ls.weight ?? null, reps: last.reps ?? ls.reps ?? null, rpe: last.rpe ?? ls.rpe ?? null } : { weight: null, reps: null, rpe: null },
    });
    saveSession(s, true);
    render();
  },
  'w-set-del'(b) {
    const s = currentSessionFromRoute();
    s.entries[+b.dataset.i].sets.pop();
    saveSession(s, true);
    render();
  },
  rest(b) {
    const e = currentSessionFromRoute().entries[+b.dataset.i];
    startTimer({ title: e.name, phases: [{ name: 'Rest', secs: e.restSeconds, kind: 'rest' }], mini: true });
  },
  'hold-go'(b) {
    const s = currentSessionFromRoute();
    const e = s.entries[+b.dataset.i];
    const set = e.sets[+b.dataset.k];
    const secs = set.holdSeconds ?? suggestOf(set).holdSeconds;
    if (!(secs > 0)) return toast('Enter a hold time first');
    startTimer({
      title: `${e.name} · set ${+b.dataset.k + 1}`,
      phases: [{ name: 'Get ready', secs: 5, kind: 'prep' }, { name: 'Hold', secs, kind: 'work' }],
      onDone: () => {
        set.holdSeconds = secs;
        set.done = true;
        saveSession(s, true);
        render();
      },
    });
  },
  'hiit-go'(b) {
    const s = currentSessionFromRoute();
    const i = +b.dataset.i;
    const e = s.entries[i];
    const t = e.target;
    startTimer({
      title: e.name,
      phases: hiitPhases(t.workSeconds, t.restSeconds, t.rounds),
      onDone: () => {
        e.roundsCompleted = t.rounds;
        e.done = true;
        saveSession(s, true);
        render();
      },
    });
  },
  'end-go'(b) {
    const s = currentSessionFromRoute();
    const e = s.entries[+b.dataset.i];
    startTimer({
      title: `${e.name} · Zone ${e.target.hrZone}`,
      phases: [{ name: 'Get ready', secs: 5, kind: 'prep' }, { name: `Zone ${e.target.hrZone}`, secs: Math.round(e.target.durationMinutes * 60), kind: 'work' }],
      onDone: () => {
        e.durationMinutes = e.target.durationMinutes;
        e.done = true;
        saveSession(s, true);
        render();
      },
    });
  },
  'w-finish'() {
    finishWorkout();
  },
  async 'w-discard'(b) {
    S.sessions = S.sessions.filter((x) => x.id !== b.dataset.s);
    await db.del('sessions', b.dataset.s);
    await setActive(null);
    toast('Workout discarded');
    go('');
  },
  async 'w-delete'(b) {
    S.sessions = S.sessions.filter((x) => x.id !== b.dataset.s);
    await db.del('sessions', b.dataset.s);
    toast('Workout deleted');
    go('progress');
  },

  // settings
  'import-paste'() {
    const text = document.getElementById('import-text').value;
    if (!text.trim()) return toast('Paste some JSON first');
    importRoutinesFromText(text);
  },
  async 'copy-prompt'() {
    const ok = await copyText(LLM_PROMPT);
    toast(ok ? 'AI prompt copied — paste it into your AI chat' : 'Copy failed');
  },
  async 'copy-example'() {
    const ok = await copyText(JSON.stringify(EXAMPLE, null, 2));
    toast(ok ? 'Example copied' : 'Copy failed');
  },
  backup() {
    downloadJSON(`openfit-backup-${todayISO()}.json`, {
      format: 'openfit-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: S.settings,
      activeRoutineId: S.activeRoutineId,
      routines: S.routines,
      sessions: S.sessions,
    });
  },
  'export-routines'() {
    downloadJSON(`openfit-routines-${todayISO()}.json`, exportRoutines(S.routines));
  },
  async wipe() {
    await Promise.all([db.clear('routines'), db.clear('sessions'), db.clear('meta')]);
    await load();
    toast('Everything erased');
    go('');
    render();
  },
};

function moveItem(routine, list, i, dir) {
  const j = i + dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  saveRoutine(routine, true);
  render();
}
function moveEntry(i, dir) {
  const s = currentSessionFromRoute();
  const j = i + dir;
  if (j < 0 || j >= s.entries.length) return;
  [s.entries[i], s.entries[j]] = [s.entries[j], s.entries[i]];
  saveSession(s, true);
  render();
}
function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'routine';
}
function notFound() {
  return `${backLink('#/', 'Today')}<div class="card empty"><p>Not found.</p></div>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const fn = actions[b.dataset.act];
  if (fn) {
    e.preventDefault();
    fn(b);
  }
});

// Ticking a set: blank fields take the suggestion, mark the row, start rest.
document.addEventListener('change', (e) => {
  const c = e.target.closest('[data-act-change="set-done"]');
  if (!c) return;
  const s = currentSessionFromRoute();
  const entry = s && s.entries[+c.dataset.i];
  if (!entry) return;
  const set = entry.sets[+c.dataset.k];
  const row = c.closest('tr');
  if (c.checked) {
    const sg = suggestOf(set);
    const fields = SET_FIELDS[entry.type];
    const required = SET_REQUIRED[entry.type];
    for (const f of fields) if (set[f] == null && sg[f] != null) set[f] = sg[f];
    if (set[required] == null) {
      set.done = false;
      c.checked = false;
      toast(entry.type === 'stretch' ? 'Enter a hold time before ticking this set' : 'Enter reps before ticking this set');
      saveSession(s);
      return;
    }
    for (const f of fields) row.querySelector(`[data-bind$=".${f}"]`).value = set[f] ?? '';
  }
  saveSession(s);
  row.classList.toggle('done', c.checked);
  c.closest('.entry').classList.toggle('done', entryDone(entry));
  document.getElementById('done-count').textContent = `${s.entries.filter(entryDone).length}/${s.entries.length} done`;
  if (c.checked && entry.restSeconds && s.id === S.activeId && !entry.sets.every((x) => x.done)) {
    startTimer({ title: entry.name, phases: [{ name: 'Rest', secs: entry.restSeconds, kind: 'rest' }], mini: true });
  }
});

// Marking cardio done: blank fields take the target.
document.addEventListener('change', (e) => {
  const c = e.target.closest('[data-act-change="cardio-done"]');
  if (!c) return;
  const s = currentSessionFromRoute();
  const entry = s && s.entries[+c.dataset.i];
  if (!entry) return;
  if (c.checked) {
    if (entry.cardioType === 'hiit' && entry.roundsCompleted == null) entry.roundsCompleted = entry.target.rounds;
    if (entry.cardioType === 'endurance' && entry.durationMinutes == null) entry.durationMinutes = entry.target.durationMinutes;
  }
  saveSession(s);
  render();
});

document.addEventListener('change', async (e) => {
  if (e.target.id === 'import-file' && e.target.files[0]) {
    await importRoutinesFromText(await readFileText(e.target.files[0]));
  } else if (e.target.id === 'restore-file' && e.target.files[0]) {
    await restoreBackup(await readFileText(e.target.files[0]));
  }
  if (e.target.id === 'import-file' || e.target.id === 'restore-file') e.target.value = '';
});

setInterval(() => {
  const el = document.getElementById('workout-elapsed');
  if (!el || !el.dataset.started) return;
  el.textContent = fmtElapsed((Date.now() - new Date(el.dataset.started).getTime()) / 1000);
}, 1000);

// ------------------------------------------------------------------ boot

(async function boot() {
  await load();
  render();
  requestPersistence();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();
