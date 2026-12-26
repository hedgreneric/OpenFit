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
