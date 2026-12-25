// Equipment + exercise catalog. The ids here are the values used in the
// JSON import format ("equipment" field). Unknown ids are still accepted
// on import and shown as-is, so the catalog is a convenience, not a limit.

export const STRENGTH_EQUIPMENT = [
  { id: 'barbell', name: 'Rack / Barbell', exercises: ['Back Squat', 'Front Squat', 'Bench Press', 'Incline Bench Press', 'Overhead Press', 'Deadlift', 'Romanian Deadlift', 'Barbell Row', 'Hip Thrust', 'Barbell Lunge', 'Barbell Curl', 'Good Morning', 'Rack Pull'] },
  { id: 'dumbbell', name: 'Dumbbells', exercises: ['Dumbbell Bench Press', 'Incline Dumbbell Press', 'Dumbbell Shoulder Press', 'Dumbbell Row', 'Dumbbell Curl', 'Hammer Curl', 'Lateral Raise', 'Rear Delt Fly', 'Dumbbell Fly', 'Goblet Squat', 'Bulgarian Split Squat', 'Dumbbell RDL', 'Dumbbell Lunge', 'Overhead Triceps Extension', 'Shrug'] },
  { id: 'cable', name: 'Cable Machine', exercises: ['Lat Pulldown', 'Seated Cable Row', 'Cable Fly', 'Triceps Pushdown', 'Overhead Cable Extension', 'Cable Curl', 'Face Pull', 'Cable Lateral Raise', 'Cable Crunch', 'Pallof Press', 'Cable Kickback', 'Straight-Arm Pulldown'] },
  { id: 'pullup_bar', name: 'Pull-up Bar', exercises: ['Pull-up', 'Chin-up', 'Neutral-Grip Pull-up', 'Hanging Leg Raise', 'Hanging Knee Raise', 'Dead Hang'] },
  { id: 'dip_station', name: 'Dip Station', exercises: ['Dip', 'Weighted Dip', 'Bench Dip', "Captain's Chair Leg Raise"] },
  { id: 'leg_extension', name: 'Leg Extension Machine', exercises: ['Leg Extension', 'Single-Leg Extension'] },
  { id: 'leg_curl', name: 'Leg Curl Machine', exercises: ['Seated Leg Curl', 'Lying Leg Curl', 'Single-Leg Curl'] },
  { id: 'back_extension', name: 'Back Extension', exercises: ['Back Extension', 'Weighted Back Extension', '45° Hip Extension'] },
  { id: 'medicine_ball', name: 'Medicine Ball', exercises: ['Medicine Ball Slam', 'Wall Ball', 'Russian Twist', 'Medicine Ball Chest Pass', 'Rotational Throw'] },
  { id: 'kettlebell', name: 'Kettlebells', exercises: ['Kettlebell Swing', 'Goblet Squat', 'Turkish Get-up', 'Kettlebell Clean', 'Kettlebell Press', 'Kettlebell Snatch', "Farmer's Carry"] },
  { id: 'leg_press', name: 'Leg Press', exercises: ['Leg Press', 'Single-Leg Press', 'Calf Press'] },
  { id: 'smith_machine', name: 'Smith Machine', exercises: ['Smith Squat', 'Smith Bench Press', 'Smith Incline Press', 'Smith Calf Raise'] },
  { id: 'machine', name: 'Other Machine', exercises: ['Chest Press Machine', 'Pec Deck', 'Shoulder Press Machine', 'Hip Abduction', 'Hip Adduction', 'Calf Raise Machine', 'Hack Squat', 'Assisted Pull-up'] },
  { id: 'ez_bar', name: 'EZ Bar', exercises: ['EZ Bar Curl', 'Skull Crusher', 'Preacher Curl'] },
  { id: 'trap_bar', name: 'Trap Bar', exercises: ['Trap Bar Deadlift', 'Trap Bar Carry'] },
  { id: 'resistance_band', name: 'Resistance Band', exercises: ['Band Pull-Apart', 'Banded Face Pull', 'Band Row'] },
  { id: 'bodyweight', name: 'Bodyweight', exercises: ['Push-up', 'Plank', 'Air Squat', 'Lunge', 'Glute Bridge', 'Burpee', 'Sit-up'] },
];

export const CARDIO_EQUIPMENT = [
  { id: 'stationary_bike', name: 'Stationary Bike' },
  { id: 'treadmill', name: 'Treadmill' },
  { id: 'rowing_machine', name: 'Rowing Machine' },
  { id: 'elliptical', name: 'Elliptical' },
  { id: 'stair_climber', name: 'Stair Climber' },
  { id: 'assault_bike', name: 'Air / Assault Bike' },
  { id: 'ski_erg', name: 'Ski Erg' },
  { id: 'jump_rope', name: 'Jump Rope' },
  { id: 'outdoor', name: 'Outdoor (run/ride)' },
];

export const STRETCH_EQUIPMENT = [
  { id: 'bodyweight', name: 'Bodyweight / Mat', exercises: ['Hamstring Stretch', 'Quad Stretch', 'Hip Flexor Stretch', 'Couch Stretch', 'Pigeon Pose', 'Figure-4 Stretch', 'Butterfly Stretch', 'Calf Stretch', "Child's Pose", 'Cat-Cow', 'Cobra Stretch', 'Downward Dog', "World's Greatest Stretch", 'Doorway Chest Stretch', 'Cross-Body Shoulder Stretch', 'Overhead Triceps Stretch', 'Lat Stretch', 'Neck Stretch', 'Seated Spinal Twist'] },
  { id: 'resistance_band', name: 'Resistance Band', exercises: ['Banded Hamstring Stretch', 'Banded Shoulder Dislocate', 'Banded Hip Distraction'] },
  { id: 'stretch_strap', name: 'Stretch Strap', exercises: ['Strap Hamstring Stretch', 'Strap Quad Stretch', 'Strap Shoulder Stretch'] },
  { id: 'foam_roller', name: 'Foam Roller', exercises: ['Thoracic Extension', 'Foam Roller Chest Opener', 'Foam Roll Quads', 'Foam Roll IT Band', 'Foam Roll Upper Back'] },
  { id: 'yoga_block', name: 'Yoga Block', exercises: ['Supported Bridge', 'Half Split', 'Supported Fish Pose'] },
  { id: 'pullup_bar', name: 'Pull-up Bar', exercises: ['Dead Hang'] },
];

export const HR_ZONES = [
  { zone: 1, name: 'Recovery', low: 0.5, high: 0.6 },
  { zone: 2, name: 'Endurance', low: 0.6, high: 0.7 },
  { zone: 3, name: 'Tempo', low: 0.7, high: 0.8 },
  { zone: 4, name: 'Threshold', low: 0.8, high: 0.9 },
  { zone: 5, name: 'VO2 Max', low: 0.9, high: 1.0 },
];

const ALL = [...STRENGTH_EQUIPMENT, ...CARDIO_EQUIPMENT, ...STRETCH_EQUIPMENT];

export function equipmentName(id) {
  const e = ALL.find((x) => x.id === id);
  if (e) return e.name;
  if (!id) return '';
  return String(id).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function hrZoneLabel(zone, maxHR) {
  const z = HR_ZONES.find((x) => x.zone === Number(zone));
  if (!z) return `Zone ${zone}`;
  let s = `Z${z.zone} · ${z.name} (${Math.round(z.low * 100)}–${Math.round(z.high * 100)}% max HR)`;
  if (maxHR) s += ` ≈ ${Math.round(z.low * maxHR)}–${Math.round(z.high * maxHR)} bpm`;
  return s;
}
