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

export const EXERCISES = [
  // ---- เวทเทรนนิ่ง ----
  { name: 'Squat', category: 'strength', met: 6, aliases: ['สควอท', 'สควอช', 'back squat'], trackingConfig: T.knee({ posture: 'upright' }) },
  { name: 'Bench Press', category: 'strength', met: 6, aliases: ['เบนช์เพรส', 'ดันอก'], trackingConfig: T.push({ orientation: 'horizontal', framing: 'torso', hybrid: 'verticalDrop' }) },
  { name: 'Deadlift', category: 'strength', met: 6, aliases: ['เดดลิฟต์', 'เด็ดลิฟ'], trackingConfig: T.hinge({ startAt: 'down' }) },
  { name: 'Overhead Press', category: 'strength', met: 5, aliases: ['โอเวอร์เฮดเพรส', 'shoulder press', 'ดันไหล่'], trackingConfig: T.push({ startAt: 'down', side: 'both', cameraAngle: 'front', posture: 'noSwing' }) },
  { name: 'Barbell Row', category: 'strength', met: 5, aliases: ['บาร์เบลโรว์', 'bent over row'], trackingConfig: T.pull({ downAngle: 90, upAngle: 150 }) },
  { name: 'Romanian Deadlift', category: 'strength', met: 6, aliases: ['โรมาเนียนเดดลิฟต์', 'rdl'], trackingConfig: T.hinge({ downAngle: 120 }) },
  { name: 'Leg Press', category: 'strength', met: 5, aliases: ['เลกเพรส', 'ถีบขา'], trackingConfig: T.knee({ upAngle: 155, framing: 'torso' }) },
  { name: 'Lat Pulldown', category: 'strength', met: 3.5, aliases: ['แลตพูลดาวน์', 'ดึงหลัง'], trackingConfig: T.pull({ framing: 'torso' }) },
  { name: 'Incline Bench Press', category: 'strength', met: 5, aliases: ['อินไคลน์เบนช์', 'ดันอกบน'], trackingConfig: T.push({ framing: 'torso', hybrid: 'verticalDrop' }) },
  { name: 'Dumbbell Bench Press', category: 'strength', met: 5, aliases: ['ดัมเบลเบนช์'], trackingConfig: T.push({ orientation: 'horizontal', framing: 'torso', hybrid: 'verticalDrop' }) },
  { name: 'Hip Thrust', category: 'strength', met: 5, aliases: ['ฮิปทรัสต์', 'ดันสะโพก'], trackingConfig: T.hinge({ startAt: 'down', orientation: 'horizontal', framing: 'torso' }) },
  { name: 'Lunge', category: 'strength', met: 4, aliases: ['ลันจ์', 'ลันช์'], trackingConfig: T.knee({ upAngle: 160 }) },
  { name: 'Bicep Curl', category: 'strength', met: 3.5, aliases: ['ไบเซปเคิร์ล', 'เคิร์ลแขน', 'curl'], trackingConfig: T.pull({ posture: 'noSwing' }) },
  { name: 'Tricep Pushdown', category: 'strength', met: 3.5, aliases: ['ไตรเซปพุชดาวน์', 'กดแขนหลัง'], trackingConfig: T.push({ downAngle: 80, upAngle: 155, startAt: 'down', framing: 'upper' }) },
  { name: 'Lateral Raise', category: 'strength', met: 3.5, aliases: ['ยกดัมเบลข้าง', 'side raise'], trackingConfig: T.raise({ posture: 'noSwing' }) },
  { name: 'Leg Extension', category: 'strength', met: 3.5, aliases: ['เลกเอ็กซ์เทนชัน', 'เตะขา'], trackingConfig: T.knee({ downAngle: 100, upAngle: 155, startAt: 'down', framing: 'torso' }) },
  { name: 'Leg Curl', category: 'strength', met: 3.5, aliases: ['เลกเคิร์ล', 'พับขา'], trackingConfig: T.knee({ downAngle: 90, upAngle: 155, framing: 'torso' }) },
  { name: 'Cable Fly', category: 'strength', met: 3.5, aliases: ['เคเบิลฟลาย', 'บีบอก'], trackingConfig: T.raise({ joints: ['wristSpread'], downAngle: 1, upAngle: 2.2, startAt: 'up', framing: 'upper' }) },
  { name: 'Clean and Jerk', category: 'strength', met: 6, aliases: ['คลีนแอนด์เจิร์ก', 'ยกน้ำหนัก'], trackingConfig: T.raise({ downAngle: 60, upAngle: 150 }) },
  { name: 'Kettlebell Swing', category: 'strength', met: 9.8, aliases: ['เคตเทิลเบลสวิง'], trackingConfig: T.hinge({ downAngle: 120 }) },

  // ---- คาร์ดิโอ ----
  { name: 'Running', category: 'cardio', met: 9.8, kcalPerKgKm: 1, aliases: ['วิ่ง', 'จ็อกกิ้ง', 'jogging', 'run'], trackingConfig: T.cardio() },
  { name: 'Treadmill Running', category: 'cardio', met: 9, kcalPerKgKm: 1, aliases: ['วิ่งลู่', 'ลู่วิ่ง', 'treadmill'], trackingConfig: T.cardio() },
  { name: 'Walking', category: 'cardio', met: 3.5, kcalPerKgKm: 0.5, aliases: ['เดิน', 'เดินเร็ว', 'walk'], trackingConfig: T.cardio({ downAngle: 150, upAngle: 168 }) },
  { name: 'Hiking', category: 'cardio', met: 6, aliases: ['เดินป่า', 'ปีนเขา'], trackingConfig: T.cardio({ downAngle: 140, upAngle: 165 }) },
  { name: 'Cycling', category: 'cardio', met: 7.5, aliases: ['ปั่นจักรยาน', 'จักรยาน', 'bike', 'bicycling'], trackingConfig: T.knee({ group: 'cardio', downAngle: 95, upAngle: 135, framing: 'torso' }) },
  { name: 'Stationary Bike', category: 'cardio', met: 6.8, aliases: ['จักรยานปั่นอยู่กับที่', 'spinning', 'สปินนิ่ง'], trackingConfig: T.knee({ group: 'cardio', downAngle: 95, upAngle: 135, framing: 'torso' }) },
  { name: 'Swimming', category: 'cardio', met: 7, aliases: ['ว่ายน้ำ', 'swim'], trackingConfig: T.cardio({ joints: ['shoulder'], downAngle: 140, upAngle: 60, cameraAngle: 'front' }) },
  { name: 'Rowing Machine', category: 'cardio', met: 7, aliases: ['เครื่องกรรเชียงบก', 'rower', 'พายเรือ'], trackingConfig: T.knee({ group: 'cardio', downAngle: 80, upAngle: 150, startAt: 'down', framing: 'torso' }) },
  { name: 'Elliptical', category: 'cardio', met: 5, aliases: ['อีลิปติคอล', 'เครื่องเดินวงรี'], trackingConfig: T.cardio({ downAngle: 145, upAngle: 165 }) },
  { name: 'Stair Climber', category: 'cardio', met: 9, aliases: ['ขึ้นบันได', 'stairmaster'], trackingConfig: T.cardio({ downAngle: 135, upAngle: 160 }) },
  { name: 'Jump Rope', category: 'cardio', met: 11.8, aliases: ['กระโดดเชือก', 'skipping'], trackingConfig: T.knee({ group: 'cardio', downAngle: 155, upAngle: 170, side: 'both', cameraAngle: 'front' }) },
  { name: 'HIIT', category: 'cardio', met: 8, aliases: ['ไฮท์', 'interval training'], trackingConfig: T.raise({ group: 'cardio', downAngle: 40, upAngle: 140 }) },
  { name: 'Boxing', category: 'cardio', met: 7.8, aliases: ['ชกมวย', 'มวยไทย', 'muay thai'], trackingConfig: T.cardio({ joints: ['elbow'], downAngle: 150, upAngle: 90, alternate: false, cameraAngle: 'front', framing: 'upper' }) },
  { name: 'Badminton', category: 'cardio', met: 5.5, aliases: ['แบดมินตัน', 'ตีแบด'], trackingConfig: T.raise({ group: 'cardio', side: 'auto', downAngle: 60, upAngle: 140 }) },
  { name: 'Football', category: 'cardio', met: 7, aliases: ['ฟุตบอล', 'เตะบอล', 'soccer'], trackingConfig: T.cardio({ downAngle: 130, upAngle: 165, alternate: false }) },
  { name: 'Basketball', category: 'cardio', met: 6.5, aliases: ['บาสเกตบอล', 'บาส'], trackingConfig: T.raise({ group: 'cardio', downAngle: 70, upAngle: 140 }) },
  { name: 'Dancing', category: 'cardio', met: 5, aliases: ['เต้น', 'แอโรบิก', 'aerobics', 'zumba'], trackingConfig: T.cardio({ joints: ['shoulder'], downAngle: 110, upAngle: 50, cameraAngle: 'front' }) },
  { name: 'Yoga', category: 'cardio', met: 2.5, aliases: ['โยคะ'], trackingConfig: T.hold({ cameraAngle: 'front', framing: 'torso' }) },

  // ---- สตรีทเวิร์กเอาต์ ----
  { name: 'Push Up', category: 'street', met: 3.8, aliases: ['วิดพื้น', 'pushup', 'push-up'], trackingConfig: T.push({ posture: 'bodyLine', orientation: 'horizontal', framing: 'torso', hybrid: 'verticalDrop' }) },
  { name: 'Pull Up', category: 'street', met: 8, aliases: ['ดึงข้อ', 'pullup', 'pull-up'], trackingConfig: T.pull({ cameraAngle: 'front', side: 'both', framing: 'torso' }) },
  { name: 'Chin Up', category: 'street', met: 8, aliases: ['ชินอัพ', 'ดึงข้อมือหงาย'], trackingConfig: T.pull({ cameraAngle: 'front', side: 'both', framing: 'torso' }) },
  { name: 'Dips', category: 'street', met: 8, aliases: ['ดิปส์', 'ดิป', 'บาร์คู่'], trackingConfig: T.push({ framing: 'torso', hybrid: 'verticalDrop' }) },
  { name: 'Muscle Up', category: 'street', met: 8, aliases: ['มัสเซิลอัพ'], trackingConfig: T.raise({ group: 'pull', downAngle: 40, upAngle: 150, startAt: 'up', cameraAngle: 'front', framing: 'torso' }) },
  { name: 'Inverted Row', category: 'street', met: 3.8, aliases: ['ออสเตรเลียนพูลอัพ', 'australian pull up'], trackingConfig: T.pull({ downAngle: 90, upAngle: 150, posture: 'bodyLine', orientation: 'horizontal', framing: 'torso' }) },
  { name: 'Handstand Push Up', category: 'street', met: 8, aliases: ['แฮนด์สแตนด์พุชอัพ', 'วิดพื้นกลับหัว'], trackingConfig: T.push({ framing: 'torso', hybrid: 'verticalDrop' }) },
  { name: 'Pistol Squat', category: 'street', met: 5, aliases: ['พิสทอลสควอท', 'สควอทขาเดียว'], trackingConfig: T.knee() },
  { name: 'Bodyweight Squat', category: 'street', met: 5, aliases: ['สควอทตัวเปล่า', 'air squat'], trackingConfig: T.knee({ posture: 'upright' }) },
  { name: 'Jump Squat', category: 'street', met: 8, aliases: ['สควอทกระโดด'], trackingConfig: T.knee({ downAngle: 110, posture: 'upright' }) },
  { name: 'Burpee', category: 'street', met: 8, aliases: ['เบอร์พี'], trackingConfig: T.hinge({ joints: ['torsoTilt'], downAngle: 65, upAngle: 30, framing: 'torso' }) },
  { name: 'Mountain Climber', category: 'street', met: 8, aliases: ['เมาท์เทนไคลม์เบอร์', 'ปีนเขาอยู่กับที่'], trackingConfig: T.cardio({ downAngle: 110, upAngle: 150, orientation: 'horizontal', framing: 'torso' }) },
  { name: 'Hanging Leg Raise', category: 'street', met: 3.8, aliases: ['ห้อยยกขา', 'leg raise'], trackingConfig: T.core({ cameraAngle: 'side', framing: 'torso' }) },
  { name: 'Plank', category: 'street', met: 3.8, aliases: ['แพลงก์', 'แพลงค์'], trackingConfig: T.hold({ posture: 'bodyLine', orientation: 'horizontal', framing: 'torso' }) },
  { name: 'Crunch', category: 'street', met: 3.8, aliases: ['ครันช์', 'ซิทอัพ', 'sit up'], trackingConfig: T.core({ orientation: 'horizontal', framing: 'torso' }) },
]

const normalize = (text) => String(text || '').trim().toLowerCase()
const BY_NAME = new Map(EXERCISES.map((exercise) => [normalize(exercise.name), exercise]))

// หาท่าจากชื่อที่บันทึกไว้ (ใช้กับ log เก่าที่ไม่มี activity_type / calories_burned)
export function findExercise(name) {
  return BY_NAME.get(normalize(name)) || null
}

// พิมพ์ค้นหา = ค้นทุกหมวด (ชื่อหรือ alias) ไม่พิมพ์ = แสดงท่าทั้งหมดของหมวดที่เลือก
export function searchExercises(query, category) {
  const q = normalize(query)
  if (!q) return EXERCISES.filter((exercise) => exercise.category === category)
  return EXERCISES.filter(
    (exercise) => normalize(exercise.name).includes(q) || exercise.aliases.some((alias) => normalize(alias).includes(q))
  ).sort((a, b) => (a.category === category ? 0 : 1) - (b.category === category ? 0 : 1))
}
