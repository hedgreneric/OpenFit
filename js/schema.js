// Routine JSON format: parsing, validation, export, and the LLM prompt.
// The format is documented in README.md — keep the two in sync.

import { uid } from './db.js';
import { STRENGTH_EQUIPMENT, CARDIO_EQUIPMENT, STRETCH_EQUIPMENT } from './catalog.js';

export const FORMAT_ID = 'openfit-routine';
export const FORMAT_VERSION = 1;

const S3 = (weight, reps, rpe, n = 3) => Array.from({ length: n }, () => ({ weight, reps, rpe }));

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const EXAMPLE = {
  format: FORMAT_ID,
  version: FORMAT_VERSION,
  routines: [
    {
      name: 'Push / Pull / Legs + Cardio',
      description: '4-day split with one conditioning day.',
      unit: 'lb',
      durationWeeks: 8,
      days: [
        {
          name: 'Push',
          weekday: 'Monday',
          exercises: [
            {
              type: 'strength',
              name: 'Bench Press',
              equipment: 'barbell',
              restSeconds: 180,
              sets: [
                { weight: 135, reps: 10, rpe: 6 },
                { weight: 185, reps: 6, rpe: 8 },
                { weight: 185, reps: 6, rpe: 8.5 },
              ],
            },
            { type: 'strength', name: 'Dip', equipment: 'dip_station', sets: S3(null, 10, 8) },
            { type: 'strength', name: 'Triceps Pushdown', equipment: 'cable', sets: [{ weight: 50, reps: 12, rpe: 8 }, { weight: 50, reps: 12, rpe: 9 }] },
          ],
        },
        {
          name: 'Pull',
          weekday: 'Tuesday',
          exercises: [
            { type: 'strength', name: 'Pull-up', equipment: 'pullup_bar', sets: S3(null, 8, 8, 4) },
            { type: 'strength', name: 'Seated Cable Row', equipment: 'cable', sets: S3(120, 10, 8) },
            { type: 'strength', name: 'Back Extension', equipment: 'back_extension', sets: S3(25, 15, 7) },
          ],
        },
        {
          name: 'Legs',
          weekday: 'Thursday',
          exercises: [
            { type: 'strength', name: 'Back Squat', equipment: 'barbell', restSeconds: 180, sets: [{ weight: 225, reps: 5, rpe: 7 }, { weight: 225, reps: 5, rpe: 8 }, { weight: 225, reps: 5, rpe: 9 }] },
            { type: 'strength', name: 'Leg Extension', equipment: 'leg_extension', sets: S3(90, 12, 9) },
            { type: 'strength', name: 'Seated Leg Curl', equipment: 'leg_curl', sets: S3(80, 12, 9) },
            { type: 'strength', name: 'Kettlebell Swing', equipment: 'kettlebell', sets: S3(53, 20, 7) },
            { type: 'stretch', name: 'Couch Stretch', equipment: 'bodyweight', notes: 'One set per side.', sets: [{ holdSeconds: 45 }, { holdSeconds: 45 }] },
            { type: 'stretch', name: 'Hamstring Stretch', equipment: 'stretch_strap', sets: [{ holdSeconds: 30 }, { holdSeconds: 30 }, { holdSeconds: 30 }] },
          ],
        },
        {
          name: 'Conditioning',
          weekday: 'Saturday',
          exercises: [
            { type: 'cardio', cardioType: 'hiit', name: 'Rower Sprints', equipment: 'rowing_machine', workSeconds: 30, restSeconds: 90, rounds: 8 },
            { type: 'cardio', cardioType: 'endurance', name: 'Zone 2 Bike', equipment: 'stationary_bike', hrZone: 2, durationMinutes: 40 },
            { type: 'stretch', name: 'Pigeon Pose', equipment: 'bodyweight', notes: 'One set per side.', sets: [{ holdSeconds: 60 }, { holdSeconds: 60 }] },
          ],
        },
      ],
    },
  ],
};

const strengthIds = STRENGTH_EQUIPMENT.map((e) => e.id).join(', ');
const cardioIds = CARDIO_EQUIPMENT.map((e) => e.id).join(', ');
const stretchIds = STRETCH_EQUIPMENT.map((e) => e.id).join(', ');

export const LLM_PROMPT = `You are helping me write a workout routine for my workout app, OpenFit. Reply with ONLY a single JSON object (no commentary, no markdown code fences) that follows this exact format so I can import it.

FORMAT
{
  "format": "openfit-routine",       // required, exactly this string
  "version": 1,                      // required, exactly 1
  "routines": [ Routine, ... ]       // one or more routines
}

Routine
{
  "name": string,                    // required
  "description": string,             // optional
  "unit": "lb" | "kg",               // optional, weight unit for this routine (default "lb")
  "durationWeeks": number | null,    // optional: how many weeks to run this program (e.g. 8); null or omitted = no limit
  "days": [ Day, ... ]               // required, in order (e.g. "Day 1", "Push", "Monday")
}

Day
{
  "name": string,                    // required, e.g. "Push", "Upper A", "Long Run"
  "weekday": "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday" | null,
                                     // required: the day of the week this workout is done (null = any day)
  "notes": string,                   // optional
  "exercises": [ Exercise, ... ]     // required, in the order they are performed
}

Exercise is one of four kinds:

1) Strength (anything with weight and reps)
{
  "type": "strength",
  "name": string,                    // e.g. "Bench Press"
  "equipment": string,               // one of: ${strengthIds}
  "restSeconds": number,             // optional, rest between sets
  "notes": string,                   // optional, cues/tempo/etc.
  "sets": [ { "weight": number|null, "reps": number, "rpe": number|null }, ... ]
}
- "sets" is ALWAYS an array with one object per set, even when every set is identical (3 identical sets = 3 objects). Sets can differ (warm-up, top set, back-off sets, pyramids).
- "weight" is in the routine's unit. Use null for bodyweight or when I should pick the weight on the day.
- "rpe" is Rate of Perceived Exertion from 1 to 10 (half steps like 7.5 allowed), or null.

2) HIIT cardio (intervals)
{
  "type": "cardio",
  "cardioType": "hiit",
  "name": string,                    // e.g. "Bike Sprints"
  "equipment": string,               // one of: ${cardioIds}
  "workSeconds": number,             // high-intensity interval length in seconds
  "restSeconds": number,             // rest interval length in seconds
  "rounds": number,                  // number of work+rest rounds
  "notes": string                    // optional
}

3) Endurance cardio (steady state)
{
  "type": "cardio",
  "cardioType": "endurance",
  "name": string,                    // e.g. "Zone 2 Treadmill Walk"
  "equipment": string,               // one of: ${cardioIds}
  "hrZone": 1 | 2 | 3 | 4 | 5,       // target heart-rate zone (Z1 50-60%, Z2 60-70%, Z3 70-80%, Z4 80-90%, Z5 90-100% of max HR)
  "durationMinutes": number,         // duration in minutes
  "notes": string                    // optional
}

4) Stretch (held stretches)
{
  "type": "stretch",
  "name": string,                    // e.g. "Hamstring Stretch"
  "equipment": string,               // one of: ${stretchIds}
  "notes": string,                   // optional, e.g. "One set per side."
  "sets": [ { "holdSeconds": number }, ... ]
}
- "sets" is ALWAYS an array with one object per set; "holdSeconds" is how long to hold the stretch for that set.
- For one-sided stretches, use one set per side and say so in "notes".

RULES
- Output valid JSON only: double quotes, no comments, no trailing commas.
- Use the equipment ids exactly as listed above.
- Give every day a "weekday". If I don't say which days I train, spread the days sensibly across the week with rest days in between.
- Any kind of exercise can appear on any day, mixed freely (e.g. stretches at the end of a strength day).

EXAMPLE
${JSON.stringify(EXAMPLE, null, 2)}

Now, here is the routine I want:
`;

// ---------- parsing / validation ----------

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function parseStrength(ex, path, errors) {
  let sets = ex.sets;
  if (!Array.isArray(sets) || sets.length === 0) {
    errors.push(`${path}.sets: must be a non-empty array with one {weight, reps, rpe} object per set`);
    sets = [];
  }
  const out = sets.map((s, i) => {
    const p = `${path}.sets[${i}]`;
    if (typeof s !== 'object' || s === null) {
      errors.push(`${p}: must be an object`);
      return { weight: null, reps: null, rpe: null };
    }
    const weight = num(s.weight);
    const reps = num(s.reps);
    const rpe = num(s.rpe);
    if (weight !== null && (!isNum(weight) || weight < 0)) errors.push(`${p}.weight: must be a number ≥ 0 or null`);
    if (reps !== null && (!isNum(reps) || reps < 0)) errors.push(`${p}.reps: must be a number ≥ 0`);
    if (rpe !== null && (!isNum(rpe) || rpe < 0 || rpe > 10)) errors.push(`${p}.rpe: must be between 0 and 10, or null`);
    return { weight, reps, rpe };
  });
  return {
    id: uid(),
    type: 'strength',
    name: String(ex.name || '').trim(),
    equipment: ex.equipment ? String(ex.equipment) : 'barbell',
    restSeconds: num(ex.restSeconds),
    notes: ex.notes ? String(ex.notes) : '',
    sets: out,
  };
}

function parseStretch(ex, path, errors) {
  let sets = ex.sets;
  if (!Array.isArray(sets) || sets.length === 0) {
    errors.push(`${path}.sets: must be a non-empty array with one {holdSeconds} object per set`);
    sets = [];
  }
  return {
    id: uid(),
    type: 'stretch',
    name: String(ex.name || '').trim(),
    equipment: ex.equipment ? String(ex.equipment) : 'bodyweight',
    notes: ex.notes ? String(ex.notes) : '',
    sets: sets.map((st, i) => {
      const p = `${path}.sets[${i}]`;
      if (typeof st !== 'object' || st === null) {
        errors.push(`${p}: must be an object like {"holdSeconds": 30}`);
        return { holdSeconds: null };
      }
      const holdSeconds = num(st.holdSeconds);
      if (!isNum(holdSeconds) || holdSeconds <= 0) errors.push(`${p}.holdSeconds: must be a number > 0`);
      return { holdSeconds };
    }),
  };
}

function parseCardio(ex, path, errors) {
  const cardioType = String(ex.cardioType || ex.mode || '').toLowerCase();
  const base = {
    id: uid(),
    type: 'cardio',
    name: String(ex.name || '').trim(),
    equipment: ex.equipment ? String(ex.equipment) : 'treadmill',
    notes: ex.notes ? String(ex.notes) : '',
  };
  if (cardioType === 'hiit') {
    const workSeconds = num(ex.workSeconds);
    const restSeconds = num(ex.restSeconds);
    const rounds = num(ex.rounds);
    if (!isNum(workSeconds) || workSeconds <= 0) errors.push(`${path}.workSeconds: must be a number > 0`);
    if (!isNum(restSeconds) || restSeconds < 0) errors.push(`${path}.restSeconds: must be a number ≥ 0`);
    if (!isNum(rounds) || rounds < 1) errors.push(`${path}.rounds: must be a number ≥ 1`);
    return { ...base, cardioType: 'hiit', workSeconds, restSeconds, rounds };
  }
  if (cardioType === 'endurance') {
    const hrZone = num(ex.hrZone);
    const durationMinutes = num(ex.durationMinutes);
    if (!isNum(hrZone) || hrZone < 1 || hrZone > 5) errors.push(`${path}.hrZone: must be 1–5`);
    if (!isNum(durationMinutes) || durationMinutes <= 0) errors.push(`${path}.durationMinutes: must be a number > 0`);
    return { ...base, cardioType: 'endurance', hrZone: isNum(hrZone) ? Math.round(hrZone) : null, durationMinutes };
  }
  errors.push(`${path}.cardioType: must be "hiit" or "endurance"`);
  return null;
}

function parseExercise(ex, path, errors) {
  if (typeof ex !== 'object' || ex === null) {
    errors.push(`${path}: must be an object`);
    return null;
  }
  if (!ex.name || !String(ex.name).trim()) errors.push(`${path}.name: required`);
  // Accept "type": "hiit"/"endurance" as shorthand for cardio.
  let type = String(ex.type || '').toLowerCase();
  if (type === 'hiit' || type === 'endurance') {
    ex = { ...ex, cardioType: type };
    type = 'cardio';
  }
  if (type === 'strength') return parseStrength(ex, path, errors);
  if (type === 'cardio') return parseCardio(ex, path, errors);
  if (type === 'stretch') return parseStretch(ex, path, errors);
  errors.push(`${path}.type: must be "strength", "cardio" or "stretch"`);
  return null;
}

// "mon", "Monday", "MONDAY" -> "Monday"; null/"" -> null; anything else -> undefined (invalid)
export function normalizeWeekday(v) {
  if (v === null || v === undefined || v === '') return null;
  const t = String(v).trim().toLowerCase();
  const hit = WEEKDAYS.find((d) => d.toLowerCase() === t || d.slice(0, 3).toLowerCase() === t);
  return hit;
}

function parseRoutine(r, path, errors) {
  if (typeof r !== 'object' || r === null) {
    errors.push(`${path}: must be an object`);
    return null;
  }
  if (!r.name || !String(r.name).trim()) errors.push(`${path}.name: required`);
  const unit = r.unit ? String(r.unit).toLowerCase() : 'lb';
  if (unit !== 'lb' && unit !== 'kg') errors.push(`${path}.unit: must be "lb" or "kg"`);
  if (!Array.isArray(r.days) || r.days.length === 0) {
    errors.push(`${path}.days: must be a non-empty array`);
  }
  const durationWeeks = num(r.durationWeeks ?? r.weeks ?? null);
  if (durationWeeks !== null && (!Number.isInteger(durationWeeks) || durationWeeks < 1)) {
    errors.push(`${path}.durationWeeks: must be a whole number of weeks ≥ 1, or null for no limit`);
  }
  const days = (Array.isArray(r.days) ? r.days : []).map((d, i) => {
    const dp = `${path}.days[${i}]`;
    if (typeof d !== 'object' || d === null) {
      errors.push(`${dp}: must be an object`);
      return null;
    }
    if (!Array.isArray(d.exercises)) errors.push(`${dp}.exercises: must be an array`);
    const weekday = normalizeWeekday(d.weekday);
    if (weekday === undefined) errors.push(`${dp}.weekday: must be a day of the week (e.g. "Monday") or null`);
    return {
      id: uid(),
      name: String(d.name || `Day ${i + 1}`).trim(),
      weekday: weekday || null,
      notes: d.notes ? String(d.notes) : '',
      exercises: (Array.isArray(d.exercises) ? d.exercises : [])
        .map((ex, j) => parseExercise(ex, `${dp}.exercises[${j}]`, errors))
        .filter(Boolean),
    };
  });
  const now = new Date().toISOString();
  return {
    id: uid(),
    name: String(r.name || '').trim(),
    description: r.description ? String(r.description) : '',
    unit: unit === 'kg' ? 'kg' : 'lb',
    durationWeeks: Number.isInteger(durationWeeks) && durationWeeks >= 1 ? durationWeeks : null,
    cycleStart: null,
    days: days.filter(Boolean),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Parse routine JSON text. Accepts:
 *  - the full format {format, version, routines: [...]}
 *  - {routine: {...}} with a single routine
 *  - a bare routine object {name, days: [...]}
 *  - a bare array of routines
 * Returns { routines, errors }.
 */
export function parseRoutineJSON(text) {
  const errors = [];
  let data;
  try {
    // Be forgiving of LLM output wrapped in ``` fences.
    const cleaned = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    data = JSON.parse(cleaned);
  } catch (e) {
    return { routines: [], errors: [`Invalid JSON: ${e.message}`] };
  }
  if (data && data.format === 'openfit-backup') {
    return { routines: [], errors: ['This is a full backup file — import it under "Restore backup" instead.'] };
  }
  let list;
  if (Array.isArray(data)) list = data;
  else if (data && Array.isArray(data.routines)) list = data.routines;
  else if (data && data.routine) list = [data.routine];
  else if (data && data.days) list = [data];
  else return { routines: [], errors: ['Could not find "routines" in the JSON.'] };

  if (data.version && data.version > FORMAT_VERSION) {
    errors.push(`File is format version ${data.version}; this app supports version ${FORMAT_VERSION}.`);
  }
  const routines = list.map((r, i) => parseRoutine(r, `routines[${i}]`, errors)).filter(Boolean);
  return { routines, errors };
}

// Convert internal routines back into the import format (ids stripped).
export function exportRoutines(routines) {
  return {
    format: FORMAT_ID,
    version: FORMAT_VERSION,
    routines: routines.map((r) => ({
      name: r.name,
      ...(r.description ? { description: r.description } : {}),
      unit: r.unit || 'lb',
      durationWeeks: Number.isInteger(Number(r.durationWeeks)) && Number(r.durationWeeks) >= 1 ? Number(r.durationWeeks) : null,
      days: r.days.map((d) => ({
        name: d.name,
        weekday: d.weekday || null,
        ...(d.notes ? { notes: d.notes } : {}),
        exercises: d.exercises.map((ex) => {
          const { id, ...rest } = ex;
          const out = {};
          for (const [k, v] of Object.entries(rest)) {
            if (v === '' || v === undefined) continue;
            if (k === 'restSeconds' && v === null && ex.type === 'strength') continue;
            out[k] = v;
          }
          return out;
        }),
      })),
    })),
  };
}
