// Per-exercise animated stick-figure icons.
//
// Every exercise/stretch gets its own two-pose animation (pose A <-> pose B,
// crossfading on a loop) — the figure, limb coordinates, and equipment prop
// are authored per exercise, not copy-pasted from a single generic icon.
// They share one small rendering engine (figure() + prop helpers) so the
// file stays maintainable, but the actual pose data — what you see move —
// is unique to each movement.
//
// Exercise names not found here fall back to a plain default icon. Add more
// by adding another entry to EX below (two pose objects: head/torso/legL/
// legR/armL/armR as [[x,y],...] polylines in a 0..60 x 0..60 box, plus an
// optional "prop" string of extra SVG markup and a "rack" string for static
// background elements like a bar, wall, or seat rail).

function pl(pts, w = 3.6) {
  return `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function headDot(p) {
  return `<circle cx="${p[0]}" cy="${p[1]}" r="4.6" fill="currentColor"/>`;
}
function bar(p1, p2) {
  return `<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="var(--strength)" stroke-width="5" stroke-linecap="round"/><circle cx="${p1[0]}" cy="${p1[1]}" r="4" fill="var(--strength)"/><circle cx="${p2[0]}" cy="${p2[1]}" r="4" fill="var(--strength)"/>`;
}
function db(...pts) {
  return pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.4" fill="var(--accent)"/>`).join('');
}
function cable(hand, anchor) {
  return `<line x1="${hand[0]}" y1="${hand[1]}" x2="${anchor[0]}" y2="${anchor[1]}" stroke="var(--hiit)" stroke-width="1.6" stroke-dasharray="2,2"/><circle cx="${anchor[0]}" cy="${anchor[1]}" r="2.6" fill="var(--hiit)"/>`;
}
function wd(p) {
  return `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="none" stroke="var(--muted)" stroke-width="2"/>`;
}

const BASE = {
  head: [30, 9],
  torso: [[30, 14], [30, 33]],
  legL: [[28, 33], [26, 46], [25, 58]],
  legR: [[32, 33], [34, 46], [35, 58]],
  armL: [[27, 16], [22, 24], [23, 31]],
  armR: [[33, 16], [38, 24], [37, 31]],
};

function pose(over) {
  return { ...BASE, ...over };
}

function renderPose(p) {
  let s = p.rack || '';
  s += pl(p.legL); s += pl(p.legR); s += pl(p.torso); s += pl(p.armL); s += pl(p.armR);
  s += headDot(p.head);
  if (p.prop) s += p.prop;
  return s;
}

const BAR_RACK = `<line x1="8" y1="2" x2="52" y2="2" stroke="var(--muted)" stroke-width="2.5"/>`;

// ---- the library --------------------------------------------------------

const EX = {
  // strength: standing upper body
  'overhead press': {
    A: pose({ armL: [[27, 16], [21, 25], [22, 31]], armR: [[33, 16], [39, 25], [38, 31]], prop: bar([22, 31], [38, 31]) }),
    B: pose({ armL: [[27, 16], [20, 8], [22, 3]], armR: [[33, 16], [40, 8], [38, 3]], prop: bar([22, 3], [38, 3]) }),
  },
  'dumbbell shoulder press': {
    A: pose({ armL: [[27, 16], [20, 25], [21, 31]], armR: [[33, 16], [40, 25], [39, 31]], prop: db([21, 31], [39, 31]) }),
    B: pose({ armL: [[27, 16], [19, 7], [22, 2]], armR: [[33, 16], [41, 7], [38, 2]], prop: db([22, 2], [38, 2]) }),
  },
  'lateral raise': {
    A: pose({ armL: [[27, 16], [25, 25], [24, 32]], armR: [[33, 16], [35, 25], [36, 32]], prop: db([24, 32], [36, 32]) }),
    B: pose({ armL: [[27, 16], [16, 15], [9, 15]], armR: [[33, 16], [44, 15], [51, 15]], prop: db([9, 15], [51, 15]) }),
  },
  'triceps pushdown': {
    A: pose({ armL: [[27, 16], [24, 22], [26, 27]], armR: [[33, 16], [36, 22], [34, 27]], prop: cable([26, 27], [30, 2]) + cable([34, 27], [30, 2]), rack: `<rect x="26" y="0" width="8" height="3" rx="1.5" fill="var(--muted)"/>` }),
    B: pose({ armL: [[27, 16], [24, 22], [25, 33]], armR: [[33, 16], [36, 22], [35, 33]], prop: cable([25, 33], [30, 2]) + cable([35, 33], [30, 2]), rack: `<rect x="26" y="0" width="8" height="3" rx="1.5" fill="var(--muted)"/>` }),
  },
  'overhead triceps extension': {
    A: pose({ armL: [[27, 16], [31, 6], [28, 13]], armR: [[33, 16], [31, 6], [30, 13]], prop: db([28, 13], [30, 13]) }),
    B: pose({ armL: [[27, 16], [29, 5], [29, 1]], armR: [[33, 16], [31, 5], [31, 1]], prop: db([29, 1], [31, 1]) }),
  },
  'hammer curl': {
    A: pose({ armL: [[27, 16], [25, 26], [25, 34]], armR: [[33, 16], [35, 26], [35, 34]], prop: db([25, 34], [35, 34]) }),
    B: pose({ armL: [[27, 16], [25, 26], [27, 18]], armR: [[33, 16], [35, 26], [33, 18]], prop: db([27, 18], [33, 18]) }),
  },
  'incline dumbbell curl': {
    A: pose({
      torso: [[28, 17], [33, 34]], legL: [[27, 34], [22, 45], [22, 56]], legR: [[33, 34], [38, 45], [38, 56]],
      armL: [[28, 17], [24, 28], [23, 36]], armR: [[32, 17], [38, 28], [39, 36]], prop: db([23, 36], [39, 36]),
      rack: `<line x1="37" y1="12" x2="42" y2="40" stroke="var(--muted)" stroke-width="3"/>`,
    }),
    B: pose({
      torso: [[28, 17], [33, 34]], legL: [[27, 34], [22, 45], [22, 56]], legR: [[33, 34], [38, 45], [38, 56]],
      armL: [[28, 17], [24, 28], [20, 22]], armR: [[32, 17], [38, 28], [42, 22]], prop: db([20, 22], [42, 22]),
      rack: `<line x1="37" y1="12" x2="42" y2="40" stroke="var(--muted)" stroke-width="3"/>`,
    }),
  },
  'preacher curl': {
    A: pose({ legL: [[27, 36], [20, 40], [14, 42]], legR: [[33, 36], [26, 42], [20, 44]], armL: [[29, 20], [24, 28], [22, 36]], armR: [[31, 20], [36, 28], [38, 36]], prop: db([22, 36], [38, 36]), rack: `<rect x="14" y="30" width="20" height="4" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
    B: pose({ legL: [[27, 36], [20, 40], [14, 42]], legR: [[33, 36], [26, 42], [20, 44]], armL: [[29, 20], [24, 28], [27, 21]], armR: [[31, 20], [36, 28], [33, 21]], prop: db([27, 21], [33, 21]), rack: `<rect x="14" y="30" width="20" height="4" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
  },
  'barbell row': {
    A: pose({ head: [19, 15], torso: [[19, 20], [30, 38]], legL: [[27, 38], [25, 48], [25, 59]], legR: [[33, 38], [35, 48], [35, 59]], armL: [[17, 21], [16, 32], [18, 40]], armR: [[23, 19], [25, 30], [27, 38]], prop: bar([18, 40], [27, 38]) }),
    B: pose({ head: [19, 15], torso: [[19, 20], [30, 38]], legL: [[27, 38], [25, 48], [25, 59]], legR: [[33, 38], [35, 48], [35, 59]], armL: [[17, 21], [15, 27], [19, 29]], armR: [[23, 19], [24, 25], [27, 27]], prop: bar([19, 29], [27, 27]) }),
  },
  'seated cable row': {
    A: pose({ head: [26, 15], torso: [[26, 20], [26, 46]], legL: [[26, 46], [36, 46], [46, 44]], legR: [[26, 46], [36, 48], [46, 46]], armL: [[24, 22], [34, 22], [46, 23]], armR: [[24, 22], [34, 22], [46, 23]], prop: cable([46, 23], [57, 20]), rack: `<rect x="55" y="14" width="5" height="12" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
    B: pose({ head: [26, 15], torso: [[26, 20], [26, 46]], legL: [[26, 46], [36, 46], [46, 44]], legR: [[26, 46], [36, 48], [46, 46]], armL: [[24, 22], [16, 22], [10, 20]], armR: [[24, 22], [16, 22], [10, 20]], prop: cable([10, 20], [57, 20]), rack: `<rect x="55" y="14" width="5" height="12" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
  },
  'pallof press': {
    A: pose({ armL: [[27, 16], [24, 22], [27, 25]], armR: [[33, 16], [36, 22], [33, 25]], prop: cable([30, 25], [2, 24]), rack: `<rect x="0" y="18" width="5" height="12" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
    B: pose({ armL: [[27, 16], [24, 22], [12, 24]], armR: [[33, 16], [36, 22], [12, 24]], prop: cable([12, 24], [2, 24]), rack: `<rect x="0" y="18" width="5" height="12" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
  },

  // strength: bench
  'bench press': {
    A: pose({
      head: [8, 40], torso: [[12, 40], [34, 40]], legL: [[34, 40], [36, 50], [30, 56]], legR: [[34, 40], [40, 50], [36, 58]],
      armL: [[16, 40], [18, 30], [18, 22]], armR: [[22, 40], [24, 30], [24, 22]], prop: bar([18, 22], [24, 22]),
      rack: `<rect x="2" y="41" width="40" height="5" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/><line x1="8" y1="2" x2="8" y2="23" stroke="var(--muted)" stroke-width="2.5"/><line x1="34" y1="2" x2="34" y2="23" stroke="var(--muted)" stroke-width="2.5"/>`,
    }),
    B: pose({
      head: [8, 40], torso: [[12, 40], [34, 40]], legL: [[34, 40], [36, 50], [30, 56]], legR: [[34, 40], [40, 50], [36, 58]],
      armL: [[16, 40], [15, 34], [19, 38]], armR: [[22, 40], [21, 34], [25, 38]], prop: bar([19, 38], [25, 38]),
      rack: `<rect x="2" y="41" width="40" height="5" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/><line x1="8" y1="2" x2="8" y2="23" stroke="var(--muted)" stroke-width="2.5"/><line x1="34" y1="2" x2="34" y2="23" stroke="var(--muted)" stroke-width="2.5"/>`,
    }),
  },
  'dumbbell bench press': {
    A: pose({
      head: [8, 40], torso: [[12, 40], [34, 40]], legL: [[34, 40], [36, 50], [30, 56]], legR: [[34, 40], [40, 50], [36, 58]],
      armL: [[16, 40], [18, 30], [18, 22]], armR: [[22, 40], [24, 30], [24, 22]], prop: db([18, 22], [24, 22]),
      rack: `<rect x="2" y="41" width="40" height="5" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/>`,
    }),
    B: pose({
      head: [8, 40], torso: [[12, 40], [34, 40]], legL: [[34, 40], [36, 50], [30, 56]], legR: [[34, 40], [40, 50], [36, 58]],
      armL: [[16, 40], [15, 34], [19, 38]], armR: [[22, 40], [21, 34], [25, 38]], prop: db([19, 38], [25, 38]),
      rack: `<rect x="2" y="41" width="40" height="5" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.5"/>`,
    }),
  },
  'incline dumbbell press': {
    A: pose({
      head: [10, 36], torso: [[14, 38], [34, 44]], legL: [[34, 44], [38, 52], [32, 57]], legR: [[34, 44], [42, 52], [38, 58]],
      armL: [[17, 38], [19, 28], [19, 20]], armR: [[23, 40], [25, 30], [25, 22]], prop: db([19, 20], [25, 22]),
      rack: `<line x1="4" y1="20" x2="16" y2="48" stroke="var(--card2)" stroke-width="6" stroke-linecap="round"/><line x1="4" y1="20" x2="16" y2="48" stroke="var(--line)" stroke-width="1" stroke-linecap="round"/>`,
    }),
    B: pose({
      head: [10, 36], torso: [[14, 38], [34, 44]], legL: [[34, 44], [38, 52], [32, 57]], legR: [[34, 44], [42, 52], [38, 58]],
      armL: [[17, 38], [14, 32], [18, 36]], armR: [[23, 40], [20, 34], [24, 38]], prop: db([18, 36], [24, 38]),
      rack: `<line x1="4" y1="20" x2="16" y2="48" stroke="var(--card2)" stroke-width="6" stroke-linecap="round"/><line x1="4" y1="20" x2="16" y2="48" stroke="var(--line)" stroke-width="1" stroke-linecap="round"/>`,
    }),
  },

  // strength: hip hinge / posterior chain
  'romanian deadlift': {
    A: pose({ armL: [[27, 16], [26, 26], [26, 34]], armR: [[33, 16], [34, 26], [34, 34]], prop: bar([26, 34], [34, 34]) }),
    B: pose({
      head: [22, 10], torso: [[24, 15], [33, 33]], legL: [[30, 33], [28, 46], [27, 58]], legR: [[34, 33], [36, 46], [37, 58]],
      armL: [[24, 15], [22, 30], [23, 46]], armR: [[33, 15], [35, 30], [34, 46]], prop: bar([23, 46], [34, 46]),
    }),
  },
  'back extension': {
    A: pose({
      head: [17, 40], torso: [[20, 38], [32, 33]], legL: [[32, 33], [46, 32], [55, 32]], legR: [[32, 33], [46, 32], [55, 32]],
      armL: [[24, 30], [27, 28], [30, 30]], armR: [[28, 30], [30, 28], [33, 30]], rack: `<line x1="32" y1="34" x2="60" y2="34" stroke="var(--muted)" stroke-width="2"/>`,
    }),
    B: pose({
      head: [15, 31], torso: [[18, 32], [32, 33]], legL: [[32, 33], [46, 32], [55, 32]], legR: [[32, 33], [46, 32], [55, 32]],
      armL: [[22, 29], [25, 27], [28, 29]], armR: [[26, 29], [29, 27], [32, 29]], rack: `<line x1="32" y1="34" x2="60" y2="34" stroke="var(--muted)" stroke-width="2"/>`,
    }),
  },
  'bulgarian split squat': {
    A: pose({ legL: [[28, 33], [22, 44], [20, 56]], legR: [[32, 33], [38, 40], [44, 38]], armL: [[27, 16], [25, 26], [25, 34]], armR: [[33, 16], [35, 26], [35, 34]], prop: db([25, 34], [35, 34]) + `<rect x="42" y="36" width="12" height="4" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
    B: pose({ legL: [[28, 33], [18, 40], [18, 56]], legR: [[32, 33], [40, 46], [44, 40]], armL: [[27, 16], [25, 26], [25, 34]], armR: [[33, 16], [35, 26], [35, 34]], prop: db([25, 34], [35, 34]) + `<rect x="42" y="38" width="12" height="4" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
  },

  // strength: legs on machines
  'leg press': {
    A: pose({
      head: [19, 16], torso: [[22, 20], [26, 36]], legL: [[26, 36], [34, 30], [42, 30]], legR: [[26, 36], [34, 32], [42, 34]], armL: [[22, 20], [18, 26], [16, 30]], armR: [[26, 20], [24, 26], [22, 30]],
      rack: `<line x1="8" y1="8" x2="22" y2="34" stroke="var(--card2)" stroke-width="7" stroke-linecap="round"/><line x1="8" y1="8" x2="22" y2="34" stroke="var(--line)" stroke-width="1" stroke-linecap="round"/><rect x="41" y="22" width="4" height="16" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>`,
    }),
    B: pose({
      head: [19, 16], torso: [[22, 20], [26, 36]], legL: [[26, 36], [40, 33], [54, 31]], legR: [[26, 36], [40, 35], [54, 37]], armL: [[22, 20], [18, 26], [16, 30]], armR: [[26, 20], [24, 26], [22, 30]],
      rack: `<line x1="8" y1="8" x2="22" y2="34" stroke="var(--card2)" stroke-width="7" stroke-linecap="round"/><line x1="8" y1="8" x2="22" y2="34" stroke="var(--line)" stroke-width="1" stroke-linecap="round"/><rect x="53" y="23" width="4" height="16" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>`,
    }),
  },
  'leg extension': {
    A: pose({ legL: [[30, 33], [24, 40], [22, 50]], legR: [[30, 33], [36, 40], [38, 50]], armL: [[27, 16], [24, 22], [23, 28]], armR: [[33, 16], [36, 22], [37, 28]], rack: `<rect x="20" y="30" width="14" height="5" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/><rect x="24" y="48" width="20" height="3" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
    B: pose({ legL: [[30, 33], [24, 40], [36, 36]], legR: [[30, 33], [36, 40], [48, 36]], armL: [[27, 16], [24, 22], [23, 28]], armR: [[33, 16], [36, 22], [37, 28]], rack: `<rect x="20" y="30" width="14" height="5" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/><rect x="36" y="33" width="20" height="3" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
  },
  'seated leg curl': {
    A: pose({ legL: [[30, 33], [24, 40], [36, 36]], legR: [[30, 33], [36, 40], [48, 36]], armL: [[27, 16], [24, 22], [23, 28]], armR: [[33, 16], [36, 22], [37, 28]], rack: `<rect x="20" y="30" width="14" height="5" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/><rect x="36" y="33" width="20" height="3" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
    B: pose({ legL: [[30, 33], [24, 40], [22, 50]], legR: [[30, 33], [36, 40], [38, 50]], armL: [[27, 16], [24, 22], [23, 28]], armR: [[33, 16], [36, 22], [37, 28]], rack: `<rect x="20" y="30" width="14" height="5" rx="2" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/><rect x="24" y="48" width="20" height="3" rx="1.5" fill="var(--card2)" stroke="var(--line)" stroke-width="1.2"/>` }),
  },

  // strength: hanging
  'pull-up': {
    A: pose({ head: [30, 19], torso: [[30, 19], [30, 38]], legL: [[29, 38], [27, 48], [26, 58]], legR: [[31, 38], [33, 48], [34, 58]], armL: [[27, 16], [23, 10], [22, 2]], armR: [[33, 16], [37, 10], [38, 2]], rack: BAR_RACK }),
    B: pose({ head: [30, 8], torso: [[30, 8], [30, 27]], legL: [[29, 27], [27, 40], [26, 52]], legR: [[31, 27], [33, 40], [34, 52]], armL: [[27, 8], [22, 5], [22, 2]], armR: [[33, 8], [38, 5], [38, 2]], rack: BAR_RACK }),
  },
  'hanging leg raise': {
    A: pose({ torso: [[30, 16], [30, 35]], legL: [[29, 35], [28, 47], [27, 59]], legR: [[31, 35], [32, 47], [33, 59]], armL: [[27, 16], [23, 8], [22, 2]], armR: [[33, 16], [37, 8], [38, 2]], rack: BAR_RACK }),
    B: pose({ torso: [[30, 16], [30, 35]], legL: [[29, 35], [40, 33], [52, 33]], legR: [[31, 35], [42, 36], [54, 36]], armL: [[27, 16], [23, 8], [22, 2]], armR: [[33, 16], [37, 8], [38, 2]], rack: BAR_RACK }),
  },

  // core
  'ab wheel rollout': {
    A: pose({ head: [29, 17], torso: [[30, 22], [31, 36]], legL: [[31, 36], [29, 50], [22, 52]], legR: [[31, 36], [33, 50], [26, 52]], armL: [[28, 24], [27, 32], [26, 38]], armR: [[32, 24], [31, 32], [30, 38]], prop: wd([26, 38]) }),
    B: pose({ head: [9, 33], torso: [[12, 34], [30, 37]], legL: [[30, 37], [29, 50], [22, 52]], legR: [[30, 37], [33, 50], [26, 52]], armL: [[14, 32], [9, 34], [4, 36]], armR: [[16, 33], [10, 35], [5, 37]], prop: wd([4, 36]) }),
  },
  'plank': {
    A: pose({ head: [10, 30], torso: [[12, 30], [34, 32]], legL: [[34, 32], [46, 32], [56, 31]], legR: [[34, 32], [46, 33], [56, 34]], armL: [[16, 30], [14, 36], [20, 37]], armR: [[18, 31], [16, 36], [22, 37]] }),
    B: pose({ head: [10, 29], torso: [[12, 29], [34, 31]], legL: [[34, 31], [46, 32], [56, 31]], legR: [[34, 31], [46, 33], [56, 34]], armL: [[16, 29], [14, 36], [20, 37]], armR: [[18, 30], [16, 36], [22, 37]] }),
  },
  'side plank': {
    A: pose({ head: [14, 22], torso: [[16, 22], [38, 24]], legL: [[38, 24], [50, 24], [60, 23]], legR: [[38, 24], [50, 24], [60, 23]], armL: [[20, 22], [20, 30], [24, 33]], armR: [[24, 20], [20, 14], [16, 9]] }),
    B: pose({ head: [14, 20], torso: [[16, 20], [38, 22]], legL: [[38, 22], [50, 24], [60, 23]], legR: [[38, 22], [50, 24], [60, 23]], armL: [[20, 20], [20, 28], [24, 31]], armR: [[24, 18], [20, 12], [16, 7]] }),
  },
  'dead bug': {
    A: pose({ head: [14, 34], torso: [[16, 34], [34, 34]], legL: [[34, 34], [46, 34], [57, 33]], legR: [[34, 34], [34, 26], [30, 22]], armL: [[20, 35], [22, 30], [26, 31]], armR: [[20, 33], [16, 26], [13, 20]] }),
    B: pose({ head: [14, 34], torso: [[16, 34], [34, 34]], legL: [[34, 34], [34, 26], [38, 22]], legR: [[34, 34], [46, 34], [57, 35]], armL: [[20, 33], [16, 26], [13, 20]], armR: [[20, 35], [22, 30], [26, 31]] }),
  },
  'v-up': {
    A: pose({ head: [12, 34], torso: [[14, 34], [34, 34]], legL: [[34, 34], [46, 34], [58, 34]], legR: [[34, 34], [46, 34], [58, 34]], armL: [[14, 33], [8, 30], [4, 26]], armR: [[14, 33], [8, 30], [4, 26]] }),
    B: pose({ head: [20, 22], torso: [[20, 24], [32, 27]], legL: [[32, 27], [36, 20], [40, 14]], legR: [[32, 27], [36, 20], [40, 14]], armL: [[20, 23], [26, 20], [32, 18]], armR: [[20, 23], [26, 20], [32, 18]] }),
  },
  'flutter kicks': {
    A: pose({ head: [14, 30], torso: [[16, 30], [34, 32]], legL: [[34, 32], [44, 26], [54, 24]], legR: [[34, 32], [42, 36], [52, 40]], armL: [[18, 30], [18, 34], [20, 36]], armR: [[18, 30], [18, 34], [20, 36]] }),
    B: pose({ head: [14, 30], torso: [[16, 30], [34, 32]], legL: [[34, 32], [42, 36], [52, 40]], legR: [[34, 32], [44, 26], [54, 24]], armL: [[18, 30], [18, 34], [20, 36]], armR: [[18, 30], [18, 34], [20, 36]] }),
  },
  'lying leg raise': {
    A: pose({ head: [14, 32], torso: [[16, 32], [34, 33]], legL: [[34, 33], [44, 34], [55, 34]], legR: [[34, 33], [44, 34], [55, 34]], armL: [[18, 32], [18, 36], [20, 38]], armR: [[18, 32], [18, 36], [20, 38]] }),
    B: pose({ head: [14, 32], torso: [[16, 32], [34, 33]], legL: [[34, 33], [36, 24], [37, 14]], legR: [[34, 33], [36, 24], [37, 14]], armL: [[18, 32], [18, 36], [20, 38]], armR: [[18, 32], [18, 36], [20, 38]] }),
  },
  'russian twist': {
    A: pose({ head: [30, 20], torso: [[30, 20], [30, 36]], legL: [[30, 36], [24, 38], [20, 32]], legR: [[30, 36], [36, 38], [40, 32]], armL: [[27, 22], [22, 27], [18, 31]], armR: [[33, 22], [28, 27], [18, 31]], prop: db([18, 31]) }),
    B: pose({ head: [30, 20], torso: [[30, 20], [30, 36]], legL: [[30, 36], [24, 38], [20, 32]], legR: [[30, 36], [36, 38], [40, 32]], armL: [[27, 22], [32, 27], [42, 31]], armR: [[33, 22], [38, 27], [42, 31]], prop: db([42, 31]) }),
  },
  'mountain climbers': {
    A: pose({ head: [10, 26], torso: [[12, 26], [34, 28]], legL: [[34, 28], [30, 30], [24, 27]], legR: [[34, 28], [46, 28], [57, 27]], armL: [[14, 25], [13, 31], [13, 36]], armR: [[14, 25], [13, 31], [13, 36]] }),
    B: pose({ head: [10, 26], torso: [[12, 26], [34, 28]], legL: [[34, 28], [46, 28], [57, 27]], legR: [[34, 28], [30, 30], [24, 27]], armL: [[14, 25], [13, 31], [13, 36]], armR: [[14, 25], [13, 31], [13, 36]] }),
  },
  'cable crunch': {
    A: pose({ head: [29, 15], torso: [[30, 20], [31, 40]], legL: [[31, 40], [28, 52], [20, 54]], legR: [[31, 40], [34, 52], [26, 54]], armL: [[27, 18], [24, 12], [28, 10]], armR: [[33, 18], [36, 12], [32, 10]], prop: cable([28, 10], [30, 1]), rack: `<rect x="26" y="0" width="8" height="3" rx="1.5" fill="var(--muted)"/>` }),
    B: pose({ head: [23, 33], torso: [[26, 30], [31, 40]], legL: [[31, 40], [28, 52], [20, 54]], legR: [[31, 40], [34, 52], [26, 54]], armL: [[25, 25], [22, 22], [25, 21]], armR: [[29, 25], [32, 22], [29, 21]], prop: cable([25, 21], [30, 1]), rack: `<rect x="26" y="0" width="8" height="3" rx="1.5" fill="var(--muted)"/>` }),
  },

  // stretches — gentle hold with a subtle bob rather than a full rep
  'hip flexor stretch': {
    A: pose({ head: [29, 9], torso: [[30, 14], [29, 34]], legL: [[29, 34], [22, 40], [16, 42]], legR: [[31, 34], [36, 46], [44, 50]], armL: [[27, 16], [23, 26], [19, 38]], armR: [[33, 16], [29, 26], [25, 38]] }),
    B: pose({ head: [30, 9], torso: [[31, 14], [30, 34]], legL: [[30, 34], [22, 40], [16, 42]], legR: [[32, 34], [36, 46], [45, 51]], armL: [[27, 16], [23, 26], [19, 38]], armR: [[33, 16], [29, 26], [25, 38]] }),
  },
  'hamstring stretch': {
    A: pose({ head: [29, 11], torso: [[30, 16], [29, 32]], legL: [[29, 32], [22, 38], [14, 38]], legR: [[31, 32], [33, 46], [34, 58]], armL: [[27, 17], [22, 26], [16, 34]], armR: [[31, 17], [26, 26], [18, 35]] }),
    B: pose({ head: [24, 19], torso: [[26, 22], [29, 32]], legL: [[29, 32], [22, 38], [14, 38]], legR: [[31, 32], [33, 46], [34, 58]], armL: [[23, 20], [19, 28], [15, 36]], armR: [[27, 20], [21, 29], [16, 37]] }),
  },
  'shoulder cross-body stretch': {
    A: pose({ armR: [[33, 16], [28, 19], [22, 20]], armL: [[27, 16], [23, 19], [20, 21]] }),
    B: pose({ head: [29, 9], armR: [[33, 16], [26, 18], [18, 18]], armL: [[27, 16], [21, 18], [17, 19]] }),
  },
  "child's pose": {
    A: pose({ head: [10, 41], torso: [[31, 40], [14, 42]], legL: [[31, 40], [26, 50], [18, 52]], legR: [[31, 40], [34, 50], [24, 52]], armL: [[20, 41], [12, 40], [4, 39]], armR: [[20, 42], [12, 41], [4, 40]] }),
    B: pose({ head: [10, 42], torso: [[31, 41], [14, 43]], legL: [[31, 41], [26, 50], [18, 52]], legR: [[31, 41], [34, 50], [24, 52]], armL: [[20, 42], [12, 41], [4, 40]], armR: [[20, 43], [12, 42], [4, 41]] }),
  },
  'calf stretch': {
    A: pose({ head: [26, 11], torso: [[30, 16], [27, 34]], legL: [[27, 34], [20, 42], [14, 44]], legR: [[29, 34], [38, 46], [46, 58]], armL: [[24, 18], [16, 20], [8, 20]], armR: [[27, 17], [18, 19], [9, 21]], rack: `<line x1="6" y1="2" x2="6" y2="58" stroke="var(--line)" stroke-width="2"/>` }),
    B: pose({ head: [25, 11], torso: [[29, 16], [26, 34]], legL: [[26, 34], [19, 42], [13, 44]], legR: [[28, 34], [38, 46], [46, 58]], armL: [[23, 18], [15, 20], [7, 20]], armR: [[26, 17], [17, 19], [8, 21]], rack: `<line x1="6" y1="2" x2="6" y2="58" stroke="var(--line)" stroke-width="2"/>` }),
  },

  // cardio
  'rowing intervals': {
    A: pose({ head: [24, 16], torso: [[26, 20], [22, 34]], legL: [[22, 34], [30, 30], [38, 28]], legR: [[22, 34], [30, 30], [38, 28]], armL: [[24, 21], [32, 22], [42, 21]], armR: [[24, 21], [32, 22], [42, 21]], prop: cable([42, 21], [56, 30]), rack: `<line x1="18" y1="34" x2="52" y2="32" stroke="var(--muted)" stroke-width="2"/>` }),
    B: pose({ head: [29, 14], torso: [[28, 18], [22, 34]], legL: [[22, 34], [34, 33], [48, 31]], legR: [[22, 34], [34, 33], [48, 31]], armL: [[26, 19], [20, 20], [14, 19]], armR: [[26, 19], [20, 20], [14, 19]], prop: cable([14, 19], [56, 30]), rack: `<line x1="18" y1="34" x2="52" y2="32" stroke="var(--muted)" stroke-width="2"/>` }),
  },
};
EX['zone 2 row'] = EX['rowing intervals'];

const FALLBACK = {
  A: pose({ armL: [[27, 16], [23, 25], [22, 32]], armR: [[33, 16], [37, 25], [38, 32]] }),
  B: pose({ armL: [[27, 16], [22, 24], [23, 16]], armR: [[33, 16], [38, 24], [37, 16]] }),
};

function norm(name) {
  return String(name || '').trim().toLowerCase();
}

let injected = false;
function ensureCSS() {
  if (injected) return;
  injected = true;
  const s = document.createElement('style');
  s.textContent = `
    .ex-anim { width: 52px; height: 52px; flex: none; }
    .ex-anim svg { width: 100%; height: 100%; color: var(--text); overflow: visible; }
    .ex-anim .f1 { animation: exFadeA 1.8s ease-in-out infinite; }
    .ex-anim .f2 { animation: exFadeB 1.8s ease-in-out infinite; }
    @keyframes exFadeA { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
    @keyframes exFadeB { 0%, 100% { opacity: 0; } 50% { opacity: 1; } }
  `;
  document.head.appendChild(s);
}

// Returns an HTML string for the small looping animation for this exercise.
export function exerciseAnim(name) {
  ensureCSS();
  const entry = EX[norm(name)] || FALLBACK;
  return `<div class="ex-anim"><svg viewBox="0 0 60 60"><g class="f1">${renderPose(entry.A)}</g><g class="f2">${renderPose(entry.B)}</g></svg></div>`;
}

export function hasAnim(name) {
  return !!EX[norm(name)];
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
