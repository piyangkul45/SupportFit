// วิดีโอสาธิตท่าแบบหุ่นจำลอง 3D (3D Mannequin) + กลุ่มรูปแบบการเคลื่อนไหว (ใช้เลือกคำแนะนำสำหรับมือใหม่)
//
// วิดีโอวนซ้ำ (MP4 + WebM) และ poster (WebP) อยู่ใน client/public/mannequin สร้างด้วย scripts/build-mannequin-videos.mjs
// เรนเดอร์จากร่างนักกีฬา 3D ชิ้นเดียวทึบของแอปเอง (scripts/mannequin/body.js: three.js) ลายเส้นใยกล้ามเนื้อเทาเงิน #94a3b8 + เอ็นขาวนวล
// มัดเป้าหมายส้ม-แดง #ea580c ; มือกำอุปกรณ์จริง (IK) เท้าราบพื้น หลังแนบเบาะ ; พื้นหลัง #0e1a24 เท่าสีการ์ด
// มาตรฐานสื่อทั้งเว็บ: ทุกท่าในรายการต้องมีแอนิเมชันหุ่น 3D ห้ามภาพถ่ายคนจริง และห้ามหุ่นอนาโตมีนิ่งยืนตรงแทนคลิป
// (มีเทสต์บังคับใน exerciseMedia.test.js)
import { findExercise } from './exerciseCatalog.js'

export const MEDIA_SOURCE = { name: 'SupportFit 3D athlete model', license: 'original', url: null }
const VIDEO_BASE = '/mannequin'

// ชื่อท่า -> ชื่อไฟล์ ("Bench Press" -> "bench-press")
export const mediaSlug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// ชื่อท่าใน exerciseCatalog -> แอนิเมชันหุ่น 3D (key ใน scripts/mannequin/motions.js)
// ท่าหลักใช้แอนิเมชันตรงท่า ; ท่าเฉพาะทางใช้แอนิเมชันของรูปแบบการเคลื่อนไหวใกล้เคียงที่สุด (ระบุไว้ในคอมเมนต์)
// เพิ่มท่าใหม่: ใส่ที่นี่ (หรือปล่อยว่างให้ใช้ PATTERN_MOTIONS ตามกลุ่ม) แล้วรัน scripts/build-mannequin-videos.mjs
export const MANNEQUIN_MOTIONS = {
  // ---- เวทเทรนนิ่ง ----
  'Squat': 'barbell-squat',
  'Lunge': 'lunge',
  'Glute Bridge': 'glute-bridge',
  'Bench Press': 'bench-press',
  'Overhead Press': 'overhead-press',
  'Barbell Row': 'barbell-row',
  'Bicep Curl': 'bicep-curl',
  'Deadlift': 'deadlift',

  // ---- คาร์ดิโอ ----
  'Jumping Jacks': 'jumping-jack',
  'High Knees': 'high-knees',

  // ---- สตรีทเวิร์กเอาต์ / แกนกลาง ----
  'Push Up': 'push-up',
  'Pull Up': 'pull-up',
  'Plank': 'plank',
  'Sit Up': 'sit-up',
  'Crunch': 'crunch',
}

// ท่า -> รูปแบบการเคลื่อนไหว (คำแนะนำ 3 ข้อ: การวางเท้า / การหายใจ / ข้อควรระวัง อยู่ใน locales: exerciseLibrary.tips.<pattern>)
export const GUIDE_PATTERNS = {
  'Squat': 'squat', 'Lunge': 'lunge', 'Glute Bridge': 'bridge', 'Deadlift': 'hinge',
  'Bench Press': 'push', 'Push Up': 'push', 'Overhead Press': 'overhead',
  'Barbell Row': 'pull', 'Pull Up': 'hang', 'Bicep Curl': 'arms',
  'Plank': 'core', 'Sit Up': 'core', 'Crunch': 'core',
  'Jumping Jacks': 'plyo', 'High Knees': 'cardio',
}
export const GUIDE_KEYS = ['stance', 'breathing', 'caution']

// Smart 3D Movement Fallback: ท่าที่ยังไม่มีแอนิเมชันเฉพาะ -> แอนิเมชันหลักของกลุ่มการเคลื่อนไหวเดียวกัน (GUIDE_PATTERNS)
export const PATTERN_MOTIONS = {
  squat: 'bodyweight-squat', hinge: 'deadlift', bridge: 'glute-bridge', lunge: 'lunge', push: 'push-up',
  overhead: 'overhead-press', pull: 'barbell-row', hang: 'pull-up', arms: 'bicep-curl', core: 'crunch',
  plyo: 'jumping-jack', cardio: 'high-knees',
}

// ท่าในรายการ -> ชื่อแอนิเมชัน (ตรงท่า หรือแอนิเมชันของกลุ่ม) ; ท่าที่ไม่รู้จัก -> null
export function motionFor(name) {
  const exercise = findExercise(name)
  if (!exercise) return null
  return MANNEQUIN_MOTIONS[exercise.name] || PATTERN_MOTIONS[GUIDE_PATTERNS[exercise.name]] || null
}

// มุมมองของคลิป: oblique = 3/4 เฉียง 40° (ไฟล์หลัก ใช้ในการ์ด) ; side = ด้านข้าง (เฉพาะป๊อปอัปรายละเอียด)
export const MEDIA_VIEWS = ['oblique', 'side']

// เรนเดอร์ไฟล์ทับชื่อเดิม = เพิ่มเลขที่นี่ ให้เบราว์เซอร์โหลดคลิป/poster ใหม่แทนไฟล์ในแคช (?v=N)
const MEDIA_VERSIONS = { squat: 3 }

const toMedia = (name, motion) => {
  const slug = mediaSlug(name)
  const base = `${VIDEO_BASE}/${slug}`
  const v = MEDIA_VERSIONS[slug] ? `?v=${MEDIA_VERSIONS[slug]}` : ''
  const oblique = {
    // MP4 (H.264) ก่อน: ไฟล์เล็กกว่าและเล่นได้ทุกเบราว์เซอร์รวม iOS ; WebM สำรองสำหรับเบราว์เซอร์ที่ไม่มี H.264
    sources: [
      { src: `${base}.mp4${v}`, type: 'video/mp4' },
      { src: `${base}.webm${v}`, type: 'video/webm' },
    ],
    poster: `${base}-poster.webp${v}`,
  }
  const side = { sources: [{ src: `${base}-side.mp4${v}`, type: 'video/mp4' }], poster: `${base}-side-poster.webp${v}` }
  return { id: motion, motion, source: MEDIA_SOURCE, ...oblique, views: { oblique, side } }
}
// object เดิมทุกครั้ง (การ์ดที่ memo ไว้จะไม่ render ซ้ำ)
const MEDIA = new Map()

// ท่าในรายการ -> { id, motion, sources: [{ src, type }], poster } ; ท่าพิมพ์เอง (ไม่อยู่ในรายการ) -> null
export function getExerciseMedia(name) {
  const exercise = findExercise(name)
  const motion = exercise && motionFor(exercise.name)
  if (!motion) return null
  if (!MEDIA.has(exercise.name)) MEDIA.set(exercise.name, toMedia(exercise.name, motion))
  return MEDIA.get(exercise.name)
}

// ท่าในรายการ -> key ของชุดคำแนะนำ ; ไม่รู้จัก -> 'general'
export function getGuidePattern(name) {
  const exercise = findExercise(name)
  return (exercise && GUIDE_PATTERNS[exercise.name]) || 'general'
}
