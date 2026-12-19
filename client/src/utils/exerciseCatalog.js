// รายชื่อท่า/กิจกรรมของ Workout Tracker แยก 3 หมวด พร้อมค่า MET (Compendium of Physical Activities)
// ใช้คำนวณแคลอรีที่เผาผลาญใน utils/calories.js
//
// category: 'strength' (เวทเทรนนิ่ง) | 'cardio' (คาร์ดิโอ) | 'street' (สตรีทเวิร์กเอาต์ / bodyweight)
// kcalPerKgKm: กิจกรรมที่ใช้ระยะทางคำนวณได้แม่นกว่าเวลา (วิ่ง ≈ 1 kcal ต่อ กก. ต่อ กม., เดิน ≈ 0.5)
// aliases: ชื่อไทย/ชื่อเรียกอื่น ใช้ค้นหา
// trackingConfig: กฎของกล้อง AI (นับครั้ง/จับเวลา, ข้อต่อที่วัด, เกณฑ์มุม, มุมกล้อง) ดู utils/exerciseTrackingRules.js
//   กล้องเปิดให้ใช้จริงเฉพาะ CAMERA_EXERCISES (ด้านล่าง) ท่าอื่นเก็บกฎไว้แต่บันทึกแบบกรอกเอง

import { TRACKING_PRESETS as T } from './exerciseTrackingRules.js'

export const CATEGORIES = ['strength', 'cardio', 'street']

// ใช้กับชื่อที่พิมพ์เองซึ่งไม่อยู่ในรายการ
export const DEFAULT_MET = { strength: 5, cardio: 6, street: 6 }

// Essential 15: คัดเหลือ 15 ท่าพื้นฐานหลัก ให้แอนิเมชัน 3D และกล้อง AI โฟกัสความแม่นยำ
// orientation 'vertical' (ท่ายืน 9 ท่า) / 'horizontal' (ท่าพื้น/ท่านอน 6 ท่า)
// category = หมวดหลัก (activity_type ในฐานข้อมูล) ; tabs = แท็บหมวดที่ท่านี้แสดง (ไม่ระบุ = [category])
//   Strength 12 ท่า (รวม Push Up, Plank, Sit Up, Crunch) / Cardio 2 ท่า / Street Workout 2 ท่า (Pull Up, Push Up)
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

  // ---- สตรีทเวิร์กเอาต์ ----
  { name: 'Push Up', category: 'strength', tabs: ['strength', 'street'], met: 3.8, aliases: ['วิดพื้น', 'pushup', 'push-up'], trackingConfig: T.push({ posture: 'bodyLine', orientation: 'horizontal', framing: 'torso', hybrid: 'verticalDrop' }) },
  { name: 'Pull Up', category: 'street', met: 8, aliases: ['ดึงข้อ', 'pullup', 'pull-up'], trackingConfig: T.pull({ cameraAngle: 'front', side: 'both', framing: 'torso' }) },

  // ---- แกนกลาง (อยู่ในแท็บ Strength) ----
  { name: 'Plank', category: 'strength', met: 3.8, aliases: ['แพลงก์', 'แพลงค์'], trackingConfig: T.hold({ posture: 'bodyLine', orientation: 'horizontal', framing: 'torso' }) },
  // ซิทอัพ: แนวไหล่-สะโพกเทียบแนวดิ่ง นอนราบ ~90° -> ลุกนั่ง < 35°
  { name: 'Sit Up', category: 'strength', met: 3.8, aliases: ['ซิทอัพ', 'ซิตอัพ', 'situp', 'sit-up'], trackingConfig: T.core({ joints: ['torsoTilt'], downAngle: 35, upAngle: 75, orientation: 'horizontal', framing: 'torso' }) },
  // ครันช์: ยกสะบักพ้นพื้น แนวไหล่-สะโพกจาก ~90° (นอน) -> < 72° (ม้วนตัว) ; เอวยังแนบพื้น
  { name: 'Crunch', category: 'strength', met: 3.8, aliases: ['ครันช์', 'ครั้นช์', 'crunches'], trackingConfig: T.core({ joints: ['torsoTilt'], downAngle: 72, upAngle: 82, orientation: 'horizontal', framing: 'torso' }) },
]


const normalize = (text) => String(text || '').trim().toLowerCase()
const BY_NAME = new Map(EXERCISES.map((exercise) => [normalize(exercise.name), exercise]))

// หาท่าจากชื่อที่บันทึกไว้ (ใช้กับ log เก่าที่ไม่มี activity_type / calories_burned)
export function findExercise(name) {
  return BY_NAME.get(normalize(name)) || null
}

// AI Workout Tracker รองรับ 3 ท่าตัวแทน (ใช้ทดสอบความแม่นยำและนำเสนอ) ครอบคลุม 3 มุมกล้อง
//   side  = ยืนหันข้าง (ท่าย่อตัว) / front = ยืนหันหน้า (ท่ายืนเคลื่อนไหว) / floor = ท่าพื้น (กล้องด้านข้างระดับพื้น)
// อีก 12 ท่าใน Exercise Library ยังบันทึกแบบกรอกเองได้ตามปกติ
export const CAMERA_EXERCISES = [
  { name: 'Squat', view: 'side' },
  { name: 'High Knees', view: 'front' },
  { name: 'Push Up', view: 'floor' },
]
const CAMERA_VIEWS = new Map(CAMERA_EXERCISES.map(({ name, view }) => [normalize(name), view]))

// ท่านี้เปิดกล้อง AI นับได้หรือไม่ (ต้องมีกฎ trackingConfig และอยู่ใน 3 ท่าตัวแทน)
export const isCameraTrackable = (exercise) => Boolean(exercise?.trackingConfig) && CAMERA_VIEWS.has(normalize(exercise.name))

// มุมกล้องที่แนะนำของท่า ('side' | 'front' | 'floor') ท่าที่กล้องไม่รองรับ = null
export const cameraViewOf = (exercise) => (isCameraTrackable(exercise) ? CAMERA_VIEWS.get(normalize(exercise.name)) : null)


// ท่านี้แสดงในแท็บหมวดนี้หรือไม่
export const inCategory = (exercise, category) => (exercise.tabs || [exercise.category]).includes(category)

// พิมพ์ค้นหา = ค้นทุกหมวด (ชื่อหรือ alias) ไม่พิมพ์ = แสดงท่าทั้งหมดของหมวดที่เลือก
export function searchExercises(query, category) {
  const q = normalize(query)
  if (!q) return EXERCISES.filter((exercise) => inCategory(exercise, category))
  return EXERCISES.filter(
    (exercise) => normalize(exercise.name).includes(q) || exercise.aliases.some((alias) => normalize(alias).includes(q))
  ).sort((a, b) => (inCategory(a, category) ? 0 : 1) - (inCategory(b, category) ? 0 : 1))
}
