// Small UI helpers.

export function esc(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Line icons (24×24 paths) from the design.
const ICONS = {
  bolt: 'M13 2 3 14h8l-1 8 10-12h-8l1-8Z',
  home: 'm3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 21v-7h6v7',
  dumbbell: 'm6.5 6.5 11 11 M4 9l5-5 3 3-5 5z M12 17l5-5 3 3-5 5z M3 5l2-2 2 2-2 2z M17 19l2-2 2 2-2 2z',
  chart: 'M3 3v18h18 M8 16v-3 M13 16V9 M18 16V5',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M12 6v6l4 2',
  layers: 'm12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  diagonal: 'M6 18 18 6 M8 6h10v10',
  play: 'm8 5 12 7-12 7z',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M16 3v4 M8 3v4 M3 10h18',
  check: 'm5 12 4 4L19 6',
  flame: 'M12 22a7 7 0 0 0 7-7c0-4-2.5-6.5-4-8-.2 2-1 3-2 4 0-4-2-7-4-9 .3 3-1.1 5.5-2.8 8A8 8 0 0 0 5 15a7 7 0 0 0 7 7Z M12 22a3 3 0 0 0 3-3c0-2-2-4-3-5-1 1-3 3-3 5a3 3 0 0 0 3 3Z',
  back: 'M20 12H5m6-6-6 6 6 6',
};
export function icon(name, size = 19) {
  const fill = name === 'bolt' || name === 'play' ? 'currentColor' : 'none';
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
}

let toastTimer;
export function toast(msg, ms = 2200) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for older iOS / non-secure contexts.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    ta.remove();
    return ok;
  }
}

export async function downloadJSON(filename, data) {
  const text = JSON.stringify(data, null, 2);
  const file = new File([text], filename, { type: 'application/json' });
  // On iPhone the share sheet is the nicest way to save to Files / AirDrop.
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function readFileText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

export function fmtSeconds(s) {
  s = Math.max(0, Math.round(s));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function fmtElapsed(s) {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600);
  if (!h) return fmtSeconds(s);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function fmtNum(n) {
  if (n === null || n === undefined || n === '') return '';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export function todayISO(d = new Date()) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

export function fmtDate(iso, opts = { weekday: 'short', month: 'short', day: 'numeric' }) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}

// Monday of the week containing the given YYYY-MM-DD.
export function weekStart(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = (dt.getDay() + 6) % 7;
  dt.setDate(dt.getDate() - day);
  return todayISO(dt);
}

// Standard gym plate denominations, heaviest first.
export const PLATE_SET = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };

// How many of each plate to put on *each side* of the bar for a target
// weight. Assumes an unlimited supply of each denomination. Returns
// { perSide, plates: [{weight, count}], achieved, exact }.
export function plateBreakdown(target, barWeight, unit = 'lb') {
  const denoms = PLATE_SET[unit] || PLATE_SET.lb;
  const perSide = (Number(target) - Number(barWeight)) / 2;
  if (!Number.isFinite(perSide) || perSide <= 0) {
    return { perSide: 0, plates: [], achieved: Number(barWeight) || 0, exact: Number(target) === Number(barWeight) };
  }
  let remaining = perSide;
  const plates = [];
  for (const d of denoms) {
    let count = 0;
    while (remaining >= d - 1e-6) {
      remaining -= d;
      count++;
    }
    if (count) plates.push({ weight: d, count });
  }
  const achievedPerSide = perSide - Math.max(remaining, 0);
  return { perSide, plates, achieved: Number(barWeight) + achievedPerSide * 2, exact: remaining < 1e-6 };
}
