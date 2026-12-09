// รายชื่อท่า/กิจกรรมของ Workout Tracker แยก 3 หมวด พร้อมค่า MET (Compendium of Physical Activities)
// ใช้คำนวณแคลอรีที่เผาผลาญใน utils/calories.js
//
// category: 'strength' (เวทเทรนนิ่ง) | 'cardio' (คาร์ดิโอ) | 'street' (สตรีทเวิร์กเอาต์ / bodyweight)
// kcalPerKgKm: กิจกรรมที่ใช้ระยะทางคำนวณได้แม่นกว่าเวลา (วิ่ง ≈ 1 kcal ต่อ กก. ต่อ กม., เดิน ≈ 0.5)
// aliases: ชื่อไทย/ชื่อเรียกอื่น ใช้ค้นหา
// trackingConfig: กฎของกล้อง AI (นับครั้ง/จับเวลา, ข้อต่อที่วัด, เกณฑ์มุม, มุมกล้อง) ดู utils/exerciseTrackingRules.js

import { TRACKING_PRESETS as T } from './exerciseTrackingRules.js'

export const CATEGORIES = ['strength', 'cardio', 'street']

// ใช้กับชื่อที่พิมพ์เองซึ่งไม่อยู่ในรายการ
export const DEFAULT_MET = { strength: 5, cardio: 6, street: 6 }

// Essential 15: คัดเหลือ 15 ท่าพื้นฐานหลัก ให้แอนิเมชัน 3D และกล้อง AI โฟกัสความแม่นยำ
// orientation 'vertical' (ท่ายืน 9 ท่า) / 'horizontal' (ท่าพื้น/ท่านอน 6 ท่า) ; หมวด (category) ตรงกับ activity_type ในฐานข้อมูล
export const EXERCISES = [
  // ---- เวทเทรนนิ่ง ----
  { name: 'Squat', category: 'strength', met: 6, aliases: ['สควอท', 'สควอช', 'back squat', 'bodyweight squat', 'air squat'], trackingConfig: T.knee({ posture: 'upright' }) },
  // split stance: ท่าบนเข่ายังงอเล็กน้อย (~160°) ลงสุดเข่าหน้า ~90°
  { name: 'Lunge', category: 'strength', met: 4, aliases: ['ลันจ์', 'ลันช์', 'lunges', 'split squat'], trackingConfig: T.knee({ downAngle: 100, upAngle: 155 }) },
  // นอนหงายชันเข่า: สะโพก (ไหล่-สะโพก-เข่า) ~130° -> ยกสะโพกจนลำตัว-ต้นขาตรง > 165°
  { name: 'Glute Bridge', category: 'strength', met: 3.5, aliases: ['กลูทบริดจ์', 'ยกสะโพก', 'bridge', 'hip bridge'], trackingConfig: T.hinge({ downAngle: 140, upAngle: 165, startAt: 'down', orientation: 'horizontal', framing: 'torso' }) },
  { name: 'Bench Press', category: 'strength', met: 6, aliases: ['เบนช์เพรส', 'ดันอก'], trackingConfig: T.push({ orientation: 'horizontal', framing: 'torso', hybrid: 'verticalDrop' }) },
  { name: 'Overhead Press', category: 'strength', met: 5, aliases: ['โอเวอร์เฮดเพรส', 'shoulder press', 'ดันไหล่'], trackingConfig: T.push({ startAt: 'down', side: 'both', cameraAngle: 'front', posture: 'noSwing' }) },
  { name: 'Barbell Row', category: 'strength', met: 5, aliases: ['บาร์เบลโรว์', 'bent over row'], trackingConfig: T.pull({ downAngle: 90, upAngle: 150 }) },
  { name: 'Bicep Curl', category: 'strength', met: 3.5, aliases: ['ไบเซปเคิร์ล', 'เคิร์ลแขน', 'curl'], trackingConfig: T.pull({ posture: 'noSwing' }) },
  { name: 'Deadlift', category: 'strength', met: 6, aliases: ['เดดลิฟต์', 'เด็ดลิฟ'], trackingConfig: T.hinge({ startAt: 'down' }) },

  // ---- คาร์ดิโอ ----
  // กระโดดตบ: มุมสะโพก-ไหล่-ศอก แขนแนบตัว < 40° -> ชูเหนือหัว > 140° (หันหน้าเข้ากล้อง)
  { name: 'Jumping Jacks', category: 'cardio', met: 8, aliases: ['กระโดดตบ', 'jumping jack', 'star jump'], trackingConfig: T.raise({ group: 'cardio', downAngle: 40, upAngle: 140 }) },
  // วิ่งยกเข่าสูง: ความสูงเข่าเทียบสะโพก (หน่วย = ความยาวลำตัว) ยืน ~0.85 -> เข่าถึงระดับเอว <= 0.3 นับสลับซ้าย-ขวา
  { name: 'High Knees', category: 'cardio', met: 8, aliases: ['ไฮนีส์', 'วิ่งยกเข่าสูง', 'ยกเข่าสูง', 'high knee'], trackingConfig: T.cardio({ joints: ['kneeLift'], downAngle: 0.3, upAngle: 0.6, cameraAngle: 'front' }) },

  // ---- สตรีทเวิร์กเอาต์ / แกนกลาง ----
  { name: 'Push Up', category: 'street', met: 3.8, aliases: ['วิดพื้น', 'pushup', 'push-up'], trackingConfig: T.push({ posture: 'bodyLine', orientation: 'horizontal', framing: 'torso', hybrid: 'verticalDrop' }) },
  { name: 'Pull Up', category: 'street', met: 8, aliases: ['ดึงข้อ', 'pullup', 'pull-up', 'chin up'], trackingConfig: T.pull({ cameraAngle: 'front', side: 'both', framing: 'torso' }) },
  { name: 'Plank', category: 'street', met: 3.8, aliases: ['แพลงก์', 'แพลงค์'], trackingConfig: T.hold({ posture: 'bodyLine', orientation: 'horizontal', framing: 'torso' }) },
  // ซิทอัพ: แนวไหล่-สะโพกเทียบแนวดิ่ง นอนราบ ~90° -> ลุกนั่ง < 35°
  { name: 'Sit Up', category: 'street', met: 3.8, aliases: ['ซิทอัพ', 'ซิตอัพ', 'situp', 'sit-up'], trackingConfig: T.core({ joints: ['torsoTilt'], downAngle: 35, upAngle: 75, orientation: 'horizontal', framing: 'torso' }) },
  // ครันช์: ยกสะบักพ้นพื้น แนวไหล่-สะโพกจาก ~90° (นอน) -> < 72° (ม้วนตัว) ; เอวยังแนบพื้น
  { name: 'Crunch', category: 'street', met: 3.8, aliases: ['ครันช์', 'ครั้นช์', 'crunches'], trackingConfig: T.core({ joints: ['torsoTilt'], downAngle: 72, upAngle: 82, orientation: 'horizontal', framing: 'torso' }) },
]

// ท่าที่เลิกแสดงในแอป (ก่อน Essential 15) เก็บแค่ MET ไว้คำนวณแคลอรีของ log เก่าที่ไม่มี calories_burned
const RETIRED_EXERCISES = [
  ['Romanian Deadlift', 'strength', 6], ['Leg Press', 'strength', 5], ['Lat Pulldown', 'strength', 3.5],
  ['Incline Bench Press', 'strength', 5], ['Dumbbell Bench Press', 'strength', 5], ['Hip Thrust', 'strength', 5],
  ['Tricep Pushdown', 'strength', 3.5], ['Lateral Raise', 'strength', 3.5], ['Leg Extension', 'strength', 3.5],
  ['Leg Curl', 'strength', 3.5], ['Cable Fly', 'strength', 3.5], ['Clean and Jerk', 'strength', 6], ['Kettlebell Swing', 'strength', 9.8],
  ['Running', 'cardio', 9.8, 1], ['Treadmill Running', 'cardio', 9, 1], ['Walking', 'cardio', 3.5, 0.5], ['Hiking', 'cardio', 6],
  ['Cycling', 'cardio', 7.5], ['Stationary Bike', 'cardio', 6.8], ['Swimming', 'cardio', 7], ['Rowing Machine', 'cardio', 7],
  ['Elliptical', 'cardio', 5], ['Stair Climber', 'cardio', 9], ['Jump Rope', 'cardio', 11.8], ['HIIT', 'cardio', 8],
  ['Boxing', 'cardio', 7.8], ['Badminton', 'cardio', 5.5], ['Football', 'cardio', 7], ['Basketball', 'cardio', 6.5],
  ['Dancing', 'cardio', 5], ['Yoga', 'cardio', 2.5],
  ['Chin Up', 'street', 8], ['Dips', 'street', 8], ['Muscle Up', 'street', 8], ['Inverted Row', 'street', 3.8],
  ['Handstand Push Up', 'street', 8], ['Pistol Squat', 'street', 5], ['Bodyweight Squat', 'street', 5], ['Jump Squat', 'street', 8],
  ['Burpee', 'street', 8], ['Mountain Climber', 'street', 8], ['Hanging Leg Raise', 'street', 3.8],
].map(([name, category, met, kcalPerKgKm]) => ({ name, category, met, ...(kcalPerKgKm ? { kcalPerKgKm } : {}) }))

const normalize = (text) => String(text || '').trim().toLowerCase()
const BY_NAME = new Map(EXERCISES.map((exercise) => [normalize(exercise.name), exercise]))
const RETIRED_BY_NAME = new Map(RETIRED_EXERCISES.map((exercise) => [normalize(exercise.name), exercise]))

// หาท่าจากชื่อที่บันทึกไว้ (ใช้กับ log เก่าที่ไม่มี activity_type / calories_burned)
export function findExercise(name) {
  return BY_NAME.get(normalize(name)) || null
}

// ท่าที่ใช้คำนวณแคลอรี: ท่าปัจจุบัน หรือท่าที่เลิกแสดงแล้ว (log เก่า) -> { name, category, met, kcalPerKgKm? } ; ไม่รู้จัก -> null
export function findActivity(name) {
  return findExercise(name) || RETIRED_BY_NAME.get(normalize(name)) || null
}

// พิมพ์ค้นหา = ค้นทุกหมวด (ชื่อหรือ alias) ไม่พิมพ์ = แสดงท่าทั้งหมดของหมวดที่เลือก
export function searchExercises(query, category) {
  const q = normalize(query)
  if (!q) return EXERCISES.filter((exercise) => exercise.category === category)
  return EXERCISES.filter(
    (exercise) => normalize(exercise.name).includes(q) || exercise.aliases.some((alias) => normalize(alias).includes(q))
  ).sort((a, b) => (a.category === category ? 0 : 1) - (b.category === category ? 0 : 1))
}
