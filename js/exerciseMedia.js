// Per-exercise media: a video search link and a static muscle-highlight diagram.

function norm(name) {
  return String(name || '').trim().toLowerCase();
}

// A YouTube search link — not a specific picked video — so it always
// resolves to something relevant without risking a stale/broken link.
export function videoSearchUrl(name) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(String(name || '') + ' exercise tutorial')}`;
}

// ---- muscle-highlight diagram --------------------------------------------
//
// A simplified front/back body silhouette with the muscles a given exercise
// trains highlighted on it — the same general pattern most lifting apps use
// (an original rendering here, not copied artwork). Picks whichever view
// (front/back) actually shows the primary muscle; muscles trained but not
// visible from that view are still named in the caption underneath.

const MUSCLE_LABEL = {
  chest: 'Chest', front_delts: 'Shoulders', rear_delts: 'Rear Delts', biceps: 'Biceps',
  triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques', traps: 'Traps',
  lats: 'Lats', lower_back: 'Lower Back', glutes: 'Glutes', quads: 'Quads',
  hamstrings: 'Hamstrings', calves: 'Calves', hip_flexors: 'Hip Flexors',
};

const REGIONS = {
  front: {
    front_delts: [[14, 24, 5], [46, 24, 5]],
    chest: [[25, 30, 7, 6], [35, 30, 7, 6]],
    biceps: [[10, 38, 4, 9], [50, 38, 4, 9]],
    forearms: [[9, 56, 3, 9], [51, 56, 3, 9]],
    abs: 'rect:24,36,12,18,4',
    obliques: [[21, 44, 3, 9], [39, 44, 3, 9]],
    hip_flexors: [[22, 58, 4], [38, 58, 4]],
    quads: [[23, 72, 5, 13], [37, 72, 5, 13]],
    calves: [[23, 92, 4, 7], [37, 92, 4, 7]],
  },
  back: {
    traps: [[30, 22, 10, 5]],
    rear_delts: [[14, 24, 5], [46, 24, 5]],
    triceps: [[10, 38, 4, 9], [50, 38, 4, 9]],
    lats: [[21, 34, 5, 10], [39, 34, 5, 10]],
    lower_back: [[30, 50, 7, 6]],
    glutes: [[23, 62, 6, 6], [37, 62, 6, 6]],
    hamstrings: [[23, 76, 5, 11], [37, 76, 5, 11]],
    calves: [[23, 92, 4, 7], [37, 92, 4, 7]],
  },
};

// name -> { view, primary: [...], secondary: [...], extra: [...] }
// "extra" are trained but not shown on this view — named in the caption only.
const MUSCLES = {
  'overhead press': { view: 'front', primary: ['front_delts'], extra: ['triceps', 'traps'] },
  'dumbbell shoulder press': { view: 'front', primary: ['front_delts'], extra: ['triceps', 'traps'] },
  'lateral raise': { view: 'front', primary: ['front_delts'], extra: ['rear_delts', 'traps'] },
  'triceps pushdown': { view: 'back', primary: ['triceps'] },
  'overhead triceps extension': { view: 'back', primary: ['triceps'] },
  'hammer curl': { view: 'front', primary: ['biceps'], secondary: ['forearms'] },
  'incline dumbbell curl': { view: 'front', primary: ['biceps'] },
  'preacher curl': { view: 'front', primary: ['biceps'] },
  'barbell row': { view: 'back', primary: ['lats'], secondary: ['rear_delts'], extra: ['biceps'] },
  'seated cable row': { view: 'back', primary: ['lats'], secondary: ['rear_delts'] },
  'pallof press': { view: 'front', primary: ['obliques'], secondary: ['abs'] },
  'bench press': { view: 'front', primary: ['chest'], secondary: ['front_delts'], extra: ['triceps'] },
  'dumbbell bench press': { view: 'front', primary: ['chest'], secondary: ['front_delts'], extra: ['triceps'] },
  'incline dumbbell press': { view: 'front', primary: ['chest'], secondary: ['front_delts'] },
  'romanian deadlift': { view: 'back', primary: ['hamstrings'], secondary: ['glutes', 'lower_back'] },
  'back extension': { view: 'back', primary: ['lower_back'], secondary: ['glutes', 'hamstrings'] },
  'bulgarian split squat': { view: 'front', primary: ['quads'], extra: ['glutes'] },
  'leg press': { view: 'front', primary: ['quads'], secondary: ['hip_flexors'], extra: ['glutes'] },
  'leg extension': { view: 'front', primary: ['quads'] },
  'seated leg curl': { view: 'back', primary: ['hamstrings'] },
  'pull-up': { view: 'back', primary: ['lats'], secondary: ['rear_delts'], extra: ['biceps'] },
  'hanging leg raise': { view: 'front', primary: ['abs'], secondary: ['hip_flexors'] },
  'ab wheel rollout': { view: 'front', primary: ['abs'], secondary: ['obliques'] },
  'plank': { view: 'front', primary: ['abs'], secondary: ['obliques'] },
  'side plank': { view: 'front', primary: ['obliques'] },
  'dead bug': { view: 'front', primary: ['abs'] },
  'v-up': { view: 'front', primary: ['abs'], secondary: ['hip_flexors'] },
  'flutter kicks': { view: 'front', primary: ['abs'], secondary: ['hip_flexors'] },
  'lying leg raise': { view: 'front', primary: ['abs'], secondary: ['hip_flexors'] },
  'russian twist': { view: 'front', primary: ['obliques'], secondary: ['abs'] },
  'mountain climbers': { view: 'front', primary: ['abs'], secondary: ['hip_flexors'] },
  'cable crunch': { view: 'front', primary: ['abs'] },
  'hip flexor stretch': { view: 'front', primary: ['hip_flexors'], secondary: ['quads'] },
  'hamstring stretch': { view: 'back', primary: ['hamstrings'] },
  'shoulder cross-body stretch': { view: 'back', primary: ['rear_delts'] },
  "child's pose": { view: 'back', primary: ['lower_back'], secondary: ['lats'] },
  'calf stretch': { view: 'front', primary: ['calves'] },
  'rowing intervals': { view: 'back', primary: ['lats', 'hamstrings'], secondary: ['lower_back'], extra: ['quads', 'biceps'] },
  'zone 2 row': { view: 'back', primary: ['lats', 'hamstrings'], secondary: ['lower_back'], extra: ['quads', 'biceps'] },
};

function muscleOutline() {
  return `
    <circle cx="30" cy="9" r="7" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/>
    <rect x="18" y="18" width="24" height="38" rx="8" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/>
    <rect x="6" y="20" width="8" height="46" rx="4" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/>
    <rect x="46" y="20" width="8" height="46" rx="4" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/>
    <rect x="18" y="58" width="10" height="40" rx="5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/>
    <rect x="32" y="58" width="10" height="40" rx="5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/>`;
}

function shape(def, color) {
  if (typeof def === 'string' && def.startsWith('rect:')) {
    const [x, y, w, h, rx] = def.slice(5).split(',').map(Number);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${color}"/>`;
  }
  return def.map((c) => (c.length === 3
    ? `<circle cx="${c[0]}" cy="${c[1]}" r="${c[2]}" fill="${color}"/>`
    : `<ellipse cx="${c[0]}" cy="${c[1]}" rx="${c[2]}" ry="${c[3]}" fill="${color}"/>`)).join('');
}

function muscleOverlay(view, keys, color) {
  const regions = REGIONS[view] || {};
  return (keys || []).filter((k) => regions[k]).map((k) => shape(regions[k], color)).join('');
}

// Returns an HTML string for the muscle-highlight diagram, or '' if this
// exercise isn't in the library yet.
export function muscleDiagram(name) {
  const m = MUSCLES[norm(name)];
  if (!m) return '';
  const primaryColor = 'var(--hiit)';
  const secondaryColor = 'color-mix(in srgb, var(--hiit) 40%, transparent)';
  const svg = `<svg viewBox="0 0 60 100">${muscleOutline()}${muscleOverlay(m.view, m.secondary, secondaryColor)}${muscleOverlay(m.view, m.primary, primaryColor)}</svg>`;
  const label = (k) => MUSCLE_LABEL[k] || k;
  const rest = [...(m.secondary || []), ...(m.extra || [])];
  const caption = `<div class="muscle-caption"><b>${m.primary.map(label).join(', ')}</b>${rest.length ? ' · ' + rest.map(label).join(', ') : ''}</div>`;
  return `<div class="muscle-map">${svg}${caption}</div>`;
}
