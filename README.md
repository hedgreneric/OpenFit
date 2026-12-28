# OpenFit

A private, offline workout tracker that installs on your iPhone as an app (a PWA). You build your own routines, log every workout, and keep weeks of history. **All data stays on your phone.** No account, no server, no tracking.

- **One active routine at a time**, with an optional **week limit**: open a routine and tap **Set as Active Routine**. Its workouts then drive the Today tab. It shows a "Week 3 of 8" tag, or an **over-limit** tag once you pass the limit (it stays fully usable).
- **Routines → Days → Exercises.** Build any program: PPL, upper/lower, 5/3/1, a running plan, or a mix. Each day can be tied to a day of the week, and the Today tab shows **today's** workout.
- **Four exercise formats**, mixed freely on any day:
  - **Strength**: a group of sets, each with **weight, reps and RPE**.
  - **Cardio · HIIT**: **high-intensity time, rest time, number of rounds**, with a built-in interval timer.
  - **Cardio · Endurance**: **target heart-rate zone and duration**, with a countdown timer.
  - **Stretch**: a group of sets, each with **how long to hold the stretch**, with a ▶ hold timer per set.
- **Equipment library**: rack/barbell, dumbbells, cable machine, pull-up bar, dip station, leg extension, leg curl, back extension, medicine ball, kettlebells, leg press, Smith machine, and more. Cardio covers the stationary bike, treadmill, rowing machine, elliptical, stair climber, air bike, ski erg, jump rope and outdoor.
- **Workout logging**: every set's weight, reps and RPE are editable each workout. Suggestions show faintly (weight from your history, reps/RPE from your routine). Type to override, tick ✓ to log; a blank field takes the suggestion. **Only ticked sets are saved to history.** A rest timer starts when you tick off a set.
- **Progress** shows your workout-day streak, weekly goal and history. **Workouts** lists past workouts grouped by routine, then by week of that routine. **Exercises** lists every exercise you've ever done, one card each, with its progression: est. 1RM (strength), rounds (HIIT), minutes (endurance) or total hold time (stretch), your best, the change since you started, and a chart.
- **JSON import/export** of routines, plus a **"Copy AI prompt"** button so any LLM can write routines for you.
- **Full backup / restore** to a single JSON file.

---

## Install on your iPhone

A PWA has to be opened once from an `https://` address so iOS can install it. After that it runs offline from your home screen and keeps its data on the device. The free, simplest host is **GitHub Pages**:

1. Push this repo to GitHub (see [Publishing](#publishing-to-github--github-pages) below) and turn on GitHub Pages.
2. On your iPhone, open `https://<your-username>.github.io/OpenFit/` in **Safari**.
3. Tap **Share → Add to Home Screen → Add**.
4. Launch **OpenFit** from the home screen. Open it once while online so every file is cached. From then on it works with no connection.

> **Your data never leaves the phone.** GitHub Pages only serves the app's code. Routines and workouts are saved in the app's on-device storage (IndexedDB), and the app makes no network requests with your data. Use **Settings → Export full backup** now and then (save it to Files/iCloud Drive), because deleting the home-screen app also deletes its data.

### Updating the app
After you change the code, bump `CACHE` in [`sw.js`](sw.js) (e.g. `openfit-v2`) and push. The phone picks up the new version in the background, and you'll see it the next time you open the app. Your data is not affected.

---

## Using it

| Tab | What it does |
| --- | --- |
| **Today** | Today's workout from your **active routine**, with **Start Workout** (or **Resume Workout** if one is in progress). On a rest day it shows the next one. Below it: the routine's other days and your week. |
| **Workouts** | Every routine, active one first. Tap a routine to see its days and their exercises, set it as active, or edit it. Tap a day to edit its exercises and weekday. |
| **Progress** | Current streak, weekly goal, and history by workout or by exercise. Tap a workout to view or edit it, or an exercise for its full session-by-session table. |
| **Settings** (gear, top right) | Import routines (paste or file), **Copy AI prompt**, weight unit (lb/kg), max HR (shows bpm for zones), weekly goal, backup/restore, erase. |

While a workout is in progress, everything autosaves, so you can close the app and come back. See [Logging a workout](#logging-a-workout).

### Streak

The streak counts workout days in a row. A day counts once you finish a workout with at least one set (or cardio) ticked. Rest days don't break it; missing a day your routine has scheduled does. If the routine's days have no weekdays set, there are no known rest days, so any day off ends the streak.

### Timers, sound and the screen

- Timer beeps play **over your music** without pausing it.
- On iPhone, the beeps follow the **Ring/Silent switch** (or Silent mode on the Action button), so silent mode mutes them. On Android, check that your **media volume** is up.
- The screen **stays on** while any timer is up, including the rest timer. On iPhone this needs iOS 18.4 or newer for the home-screen app. If you lock the phone yourself or switch to another app, the beeps can't play until you come back.

### Active routine and week limit

- **Set as Active Routine** makes a routine your current program and starts its week clock today (week 1). Only one routine can be active; setting another replaces it (its history is kept).
- **Week limit** (routine page → *Edit routine*, or `durationWeeks` in JSON): how many weeks to run the program. Blank / `null` means no limit.
- The active routine shows **Week N of M**. Once you're past the limit it shows **Over M-week limit · week N** in amber. You can keep using it as long as you like.
- Changing the limit mid-way keeps the routine's start date and just re-checks against the new limit (e.g. week 6 of a 4-week limit becomes week 6 of 8 if you raise it to 8).
- **Restart week count** (routine page) sets the start to today, so you're back to week 1. **Stop following** makes it inactive without starting another.
- You can still open any routine and start a single day from it, active or not.

### Logging a workout

Each set has empty **weight / reps / RPE** boxes showing faint, italic **suggestions**:

| Field | Suggestion comes from |
| --- | --- |
| Weight | What you actually lifted for that set the last time you completed this exercise. If you've never done it, the routine's target weight. |
| Reps, RPE | The routine's targets. If the routine has none, what you did last time. |

- **Type a value** to override the suggestion for that set.
- **Tick ✓** when the set is done. Any field you left blank takes the suggestion, so if you did exactly what was suggested, just tick.
- **Unticked sets are not saved.** When you tap **Finish workout**, sets without ✓ (and cardio not marked **Done**) are dropped, and you're told how many. A workout with nothing ticked isn't saved at all.
- Ticked sets feed **Progress → Exercises** (your progression per exercise) and next workout's suggestions. They also feed the "Last (date): …" line shown on each exercise.
- Cardio works the same way: tick **Done** and a blank *Rounds done* / *Minutes* takes the target.
- Stretches work like strength sets with one field, **Hold (sec)**. The suggestion is the routine's hold time (or last time's). Tap **Hold** for a 5-second get-ready plus a countdown that ticks the set when it ends, or tick ✓ yourself.

Ways to add a routine: **New routine** (build it in the app), **Import** a JSON file, paste JSON, or **Load sample** to see an example.

---

## Routine JSON format

Routines are imported and exported as JSON in this format (version 1). A complete example is in [`examples/sample-routine.json`](examples/sample-routine.json).

```jsonc
{
  "format": "openfit-routine",   // required, exactly this string
  "version": 1,                  // required
  "routines": [                  // one or more routines
    {
      "name": "Push / Pull / Legs",       // required
      "description": "Optional text",     // optional
      "unit": "lb",                       // optional: "lb" (default) or "kg"
      "durationWeeks": 8,                 // optional: week limit for the program; null or omitted = no limit
      "days": [                           // required, in order
        {
          "name": "Push",                 // required
          "weekday": "Monday",            // day of the week (Monday…Sunday), or null for "any day"
          "notes": "Optional",            // optional
          "exercises": [ /* Exercise objects, in order */ ]
        }
      ]
    }
  ]
}
```

### Exercise: Strength
```json
{
  "type": "strength",
  "name": "Bench Press",
  "equipment": "barbell",
  "restSeconds": 180,
  "notes": "Pause on chest",
  "sets": [
    { "weight": 135, "reps": 10, "rpe": 6 },
    { "weight": 185, "reps": 6,  "rpe": 8 },
    { "weight": 185, "reps": 6,  "rpe": 8.5 }
  ]
}
```
- `sets` is **always an array** with one object per set, even when every set is identical (3 × 10 @ 135 = three `{ "weight": 135, "reps": 10, "rpe": 8 }` objects). Each object is one round of that exercise. They are grouped under the exercise and can all be different (warm-ups, top sets, back-offs, pyramids).
- `weight`: number in the routine's unit, or `null` for bodyweight / pick on the day.
- `reps`: number.
- `rpe`: Rate of Perceived Exertion, 1–10 (half steps like `7.5` allowed), or `null`.
- `restSeconds`, `notes`: optional.

### Exercise: Cardio · HIIT
```json
{
  "type": "cardio",
  "cardioType": "hiit",
  "name": "Rower Sprints",
  "equipment": "rowing_machine",
  "workSeconds": 30,
  "restSeconds": 90,
  "rounds": 8
}
```

### Exercise: Cardio · Endurance
```json
{
  "type": "cardio",
  "cardioType": "endurance",
  "name": "Zone 2 Bike",
  "equipment": "stationary_bike",
  "hrZone": 2,
  "durationMinutes": 40
}
```
`hrZone` is 1–5: Z1 50–60%, Z2 60–70%, Z3 70–80%, Z4 80–90%, Z5 90–100% of max heart rate.

### Exercise: Stretch
```json
{
  "type": "stretch",
  "name": "Couch Stretch",
  "equipment": "bodyweight",
  "notes": "One set per side.",
  "sets": [
    { "holdSeconds": 45 },
    { "holdSeconds": 45 }
  ]
}
```
- `sets` is **always an array** with one object per set; `holdSeconds` is how long to hold the stretch for that set (a number > 0).
- For one-sided stretches, use one set per side and say so in `notes`.
- `equipment` and `notes` are optional (`equipment` defaults to `bodyweight`).

### Equipment ids
| Strength | Cardio | Stretch |
| --- | --- | --- |
| `barbell` (rack / barbell), `dumbbell`, `cable`, `pullup_bar`, `dip_station`, `leg_extension`, `leg_curl`, `back_extension`, `medicine_ball`, `kettlebell`, `leg_press`, `smith_machine`, `machine` (other), `ez_bar`, `trap_bar`, `resistance_band`, `bodyweight` | `stationary_bike`, `treadmill`, `rowing_machine`, `elliptical`, `stair_climber`, `assault_bike`, `ski_erg`, `jump_rope`, `outdoor` | `bodyweight` (bodyweight / mat), `resistance_band`, `stretch_strap`, `foam_roller`, `yoga_block`, `pullup_bar` |

Unknown equipment ids are still accepted and shown as text, so you're never blocked by the list.

### durationWeeks
A whole number of weeks ≥ 1, or `null` / omitted for no limit. The week clock itself (when you pressed **Start routine**) is app state, not part of the routine file. It's included in full backups but not in routine exports, so a shared routine always starts fresh.

### Weekday
`weekday` on each day is one of `"Monday"` … `"Sunday"` (3-letter forms like `"mon"` and any capitalization are accepted on import and normalized), or `null` if the day isn't tied to a weekday. Exports always include it.

### How lenient the importer is
- Also accepts `{"routine": {...}}`, a bare routine object, or a bare array of routines.
- Strips ```` ```json ```` fences that chatbots tend to add.
- `"type": "hiit"` / `"type": "endurance"` work as shorthand for cardio.
- `type` must be `"strength"`, `"cardio"` or `"stretch"`.
- If anything is invalid, **nothing is imported**, and you get a list of errors with exact paths (e.g. `routines[0].days[1].exercises[2].rounds: must be a number ≥ 1`).

Importing always **adds** routines. It never overwrites existing ones. Export a routine from its page (**Export JSON** / **Copy JSON**) to share it or edit it by hand.

---

## Making routines with an AI (Copy AI prompt)

1. Open **Settings → Make a routine with AI → 📋 Copy AI prompt**.
2. Paste it into ChatGPT, Claude, Gemini, or any other LLM. The prompt explains the whole JSON format above, lists the equipment ids, includes a full example, and ends with *"Now, here is the routine I want:"*.
3. Type what you want after it. For example: *"4 days a week, hypertrophy focus, I have a full gym, add two 20-minute zone 2 sessions and one rowing HIIT finisher, use kg"*.
4. Copy the AI's JSON reply, then go to **Settings → Import a routine**, paste it, and tap **Import pasted JSON**. If something is off, the error list tells you (or the AI) exactly what to fix.

The prompt text lives in [`js/schema.js`](js/schema.js) (`LLM_PROMPT`). If you change the format, update it there and in this README.

---

## Backup format

**Settings → Export full backup** writes `openfit-backup-YYYY-MM-DD.json`:

```jsonc
{
  "format": "openfit-backup",
  "version": 1,
  "exportedAt": "2026-12-24T18:00:00.000Z",
  "settings": { "unit": "lb", "maxHR": 190 },
  "routines": [ /* routines, with ids */ ],
  "sessions": [ /* every logged workout */ ]
}
```

**Restore backup** merges by id: matching items are overwritten and everything else is kept. So restoring onto a fresh phone gives you everything back.

---

## Development

No build step and no dependencies. It's plain HTML, CSS and ES modules.

```bash
cd OpenFit
python3 -m http.server 8000
# open http://localhost:8000
```

```
index.html              app shell
manifest.webmanifest    PWA manifest
sw.js                   service worker (offline cache) — bump CACHE on every release
css/styles.css
js/app.js               router, views, workout logging, history, settings
js/schema.js            routine JSON parsing/validation/export + the AI prompt
js/catalog.js           equipment, exercise suggestions, HR zones
js/db.js                IndexedDB storage
js/timer.js             interval / rest timer
js/ui.js                helpers (copy, download/share, formatting)
icons/                  app icons (regenerate with: python3 tools/make-icons.py)
examples/               sample routine JSON
```

---

## Publishing to GitHub + GitHub Pages

```bash
# from inside the OpenFit folder, with the GitHub CLI:
gh repo create OpenFit --public --source=. --remote=origin --push
gh api -X POST repos/{owner}/OpenFit/pages -f "source[branch]=main" -f "source[path]=/"
```

Or without the CLI: create an empty repo named `OpenFit` on github.com, then

```bash
git remote add origin https://github.com/<your-username>/OpenFit.git
git push -u origin main
```

and enable Pages under **Settings → Pages → Deploy from a branch → `main` / `(root)`**. The app will be at `https://<your-username>.github.io/OpenFit/` within a minute or two.

> GitHub Pages on a free account needs a **public** repo. That's fine here: the repo only holds the app's code, never your workout data.
