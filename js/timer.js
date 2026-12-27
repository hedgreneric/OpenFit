// Interval / countdown timer used for HIIT, endurance, and rest between sets.
// Uses wall-clock end times so it stays correct if the phone sleeps briefly.

import { esc, fmtSeconds } from './ui.js';

let audioCtx;
let wakeLock;
let lockPending = false;
let state = null; // { title, phases:[{name, secs, kind}], idx, endAt, pausedLeft, mini, onDone }
let tick;

// iOS can leave an AudioContext 'interrupted', or silently dead, after the app
// is backgrounded or another app takes over audio. So each new timer gets a
// fresh one, created inside the tap that started it.
function openAudio(fresh = false) {
  try {
    // 'ambient' plays on top of the user's music instead of pausing it.
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    if (fresh && audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
  } catch {}
}

// Square waves at full volume, so the beeps cut through music.
function beep(freq = 880, ms = 160, times = 1) {
  try {
    openAudio();
    for (let i = 0; i < times; i++) {
      const t0 = audioCtx.currentTime + i * (ms / 1000 + 0.08);
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'square';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(1, t0 + 0.01);
      g.gain.setValueAtTime(1, t0 + (ms / 1000) * 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0);
      o.stop(t0 + ms / 1000 + 0.02);
    }
  } catch {}
  if (navigator.vibrate) navigator.vibrate(200);
}

// Keep the screen on while a timer is up: iOS suspends the page, and its
// sound, once the phone locks.
async function lockScreen(on) {
  try {
    if (!on) {
      const held = wakeLock;
      wakeLock = null;
      if (held) await held.release();
    } else if ('wakeLock' in navigator && !wakeLock && !lockPending) {
      lockPending = true;
      const lock = await navigator.wakeLock.request('screen');
      lockPending = false;
      if (!state) return await lock.release(); // timer ended while we waited
      wakeLock = lock;
      lock.addEventListener('release', () => {
        if (wakeLock === lock) wakeLock = null;
      });
    }
  } catch {
    lockPending = false;
  }
}

function el() {
  return document.getElementById('timer');
}

function left() {
  if (!state) return 0;
  if (state.pausedLeft != null) return state.pausedLeft;
  return (state.endAt - Date.now()) / 1000;
}

function render() {
  const root = el();
  if (!state) {
    root.className = '';
    root.innerHTML = '';
    return;
  }
  const ph = state.phases[state.idx];
  const secs = left();
  const paused = state.pausedLeft != null;
  if (state.mini) {
    root.className = 'mini';
    root.innerHTML = `
      <div class="mini-bar">
        <span class="mini-label">${esc(ph.name)}</span>
        <span class="mini-time">${fmtSeconds(Math.ceil(secs))}</span>
        <button data-timer="add15" class="btn small ghost">+15s</button>
        <button data-timer="stop" class="btn small ghost">Skip</button>
      </div>`;
    return;
  }
  const workPhases = state.phases.filter((p) => p.kind === 'work');
  const round = state.phases.slice(0, state.idx + 1).filter((p) => p.kind === 'work').length;
  root.className = 'full ' + (ph.kind || '');
  root.innerHTML = `
    <div class="timer-inner">
      <div class="timer-title">${esc(state.title)}</div>
      <div class="timer-phase">${esc(ph.name)}</div>
      <div class="timer-clock">${fmtSeconds(Math.ceil(secs))}</div>
      ${workPhases.length > 1 ? `<div class="timer-round">Round ${round} / ${workPhases.length}</div>` : ''}
      <div class="timer-next">${state.phases[state.idx + 1] ? 'Next: ' + esc(state.phases[state.idx + 1].name) + ' ' + fmtSeconds(state.phases[state.idx + 1].secs) : 'Last interval'}</div>
      <div class="timer-actions">
        <button data-timer="${paused ? 'resume' : 'pause'}" class="btn">${paused ? 'Resume' : 'Pause'}</button>
        <button data-timer="skip" class="btn ghost">Skip ›</button>
        <button data-timer="stop" class="btn danger">Stop</button>
      </div>
    </div>`;
}

function step() {
  if (!state || state.pausedLeft != null) return;
  if (left() <= 0) {
    advance();
  } else {
    const secs = Math.ceil(left());
    if (secs <= 3 && secs !== state.lastCount) {
      state.lastCount = secs;
      beep(660, 90);
    }
    const clock = el().querySelector('.timer-clock, .mini-time');
    if (clock) clock.textContent = fmtSeconds(secs);
  }
}

function advance() {
  state.idx++;
  state.lastCount = null;
  if (state.idx >= state.phases.length) {
    beep(990, 250, 5);
    const done = state.onDone;
    stop();
    if (done) done();
    return;
  }
  const ph = state.phases[state.idx];
  beep(ph.kind === 'work' ? 990 : 520, 250, 2);
  state.endAt = Date.now() + ph.secs * 1000;
  render();
}

export function startTimer({ title, phases, mini = false, onDone }) {
  phases = phases.filter((p) => p.secs > 0);
  if (!phases.length) return;
  clearInterval(tick);
  state = { title, phases, idx: 0, endAt: Date.now() + phases[0].secs * 1000, pausedLeft: null, mini, onDone };
  openAudio(true);
  beep(mini ? 520 : 990, 120);
  lockScreen(true);
  render();
  tick = setInterval(step, 250);
}

export function stop() {
  clearInterval(tick);
  state = null;
  lockScreen(false);
  render();
}

export function hiitPhases(work, rest, rounds) {
  const phases = [{ name: 'Get ready', secs: 5, kind: 'prep' }];
  for (let i = 0; i < rounds; i++) {
    phases.push({ name: 'WORK', secs: work, kind: 'work' });
    if (rest > 0 && i < rounds - 1) phases.push({ name: 'Rest', secs: rest, kind: 'rest' });
  }
  return phases;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-timer]');
  if (!b || !state) return;
  const a = b.dataset.timer;
  if (a === 'pause') state.pausedLeft = left();
  if (a === 'resume') {
    state.endAt = Date.now() + state.pausedLeft * 1000;
    state.pausedLeft = null;
  }
  if (a === 'skip') return advance();
  if (a === 'add15') state.endAt += 15000;
  if (a === 'stop') return stop();
  render();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state) {
    openAudio();
    lockScreen(true);
  }
});

// iOS may only let audio or the wake lock restart from a tap.
document.addEventListener('pointerup', () => {
  if (!state) return;
  openAudio();
  lockScreen(true);
});
