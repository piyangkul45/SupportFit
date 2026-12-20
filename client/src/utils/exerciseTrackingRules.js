// Universal Biomechanics Rep Counter Engine
// นับจำนวนครั้ง / จับเวลา / ตรวจฟอร์ม และตรวจการจัดระยะกล้อง จาก landmark ของ MediaPipe Pose
// ไม่ขึ้นกับกล้องหรือ React จึงทดสอบได้ด้วย landmark จำลอง (exerciseTrackingRules.test.js)
//
// trackingConfig ของแต่ละท่า (ผูกไว้ใน exerciseCatalog.js):
//   type:        'rep'       นับรอบจากค่าวัด 1 ค่า (มุมข้อต่อหรือสัดส่วนระยะ)
//                'alternate' นับทุกครั้งที่ข้างซ้าย/ขวาทำครบจังหวะ (ยกเข่า ชก ก้าว)
//                'hold'      จับเวลาเฉพาะตอนที่ฟอร์มถูกต้อง (Plank, Yoga)
//   group:       push | pull | knee | hinge | core | raise | cardio | hold  (ใช้เลือกข้อความแนะนำ)
//   joints:      ค่าที่วัด: 'elbow' | 'knee' | 'hip' | 'shoulder' | 'torsoTilt' | 'wristSpread' | 'kneeLift'
//                kneeLift = (เข่า.y - สะโพก.y) / ความยาวลำตัว (ไหล่-สะโพก) ยืน ≈ 0.85, เข่าถึงระดับเอว ≈ 0.1-0.3
//                ใช้ได้ทั้งกล้องหน้าและข้าง (มุมสะโพก 2D จากกล้องหน้าแทบไม่เปลี่ยนตอนยกเข่าเข้าหากล้อง)
//   downAngle:   เกณฑ์ของตำแหน่ง "ลง" (ศอกพับ / เข่าย่อ / สะโพกพับ) ต้องผ่านเกณฑ์นี้ถึงนับว่าลงสุด
//   upAngle:     เกณฑ์ของตำแหน่ง "ขึ้น" (แขนตึง / ยืนตรง) ต้องกลับมาผ่านเกณฑ์นี้ถึงบวก +1
//   startAt:     'up' (ค่าเริ่มต้น) = เริ่มจากท่าขึ้น เช่น Squat ; 'down' = เริ่มจากท่าลง เช่น Deadlift จากพื้น
//   side:        'auto' ใช้ข้างที่กล้องเห็นชัดกว่า | 'both' เฉลี่ยสองข้าง (กล้องหน้า)
//   cameraAngle: 'side' | 'front'  แนะนำมุมกล้องก่อนเริ่ม
//   posture:     null | 'upright' (ลำตัวไม่ก้มเกิน) | 'bodyLine' (ไหล่-สะโพก-ข้อเท้าเป็นเส้นตรง) | 'noSwing' (ไม่เหวี่ยงตัว)
//   framing:     'full' (ค่าเริ่มต้น ท่ายืน หัวจรดเท้า) | 'upper' (ท่ายืนบนเครื่อง หัวถึงสะโพก)
//                'torso' (ท่าที่ไม่ใช่ท่ายืน: นอน/นั่ง/ห้อยตัว/ท่าพื้น) ขอแค่เห็นศีรษะ ไหล่ สะโพก และแขน/ขาที่ออกแรง
//                ของข้างที่กล้องเห็นชัดที่สุด (visibility > 0.35) ไม่บังคับให้เห็นถึงข้อเท้า
//   orientation: 'vertical' (ค่าเริ่มต้น) | 'horizontal' (ท่านอนราบ: แนะนำวางกล้องระดับพื้น + กรอบนำสายตาแนวนอน)
//   hybrid:      'verticalDrop' = นับจากมุมศอก หรือ ระยะไหล่ลดลงหาข้อมือ (แกน Y) อย่างใดอย่างหนึ่งครบรอบก็นับ
//                (กล้องตั้งเฉียงแล้ววัดมุมศอกเพี้ยน ยังนับวิดพื้นได้)
//
// State machine (type 'rep'): READY -> DOWN (ลงจนผ่าน downAngle) -> UP (กลับผ่าน upAngle) = +1
//   ลงไม่สุดแล้วกลับขึ้น = นับเป็น "ทำผิด" (TOO_SHALLOW) ไม่บวกเป็นครั้งที่ถูกต้อง
//   ยังไม่กลับถึง upAngle = ยังไม่นับ (ต้องเหยียด/ยืนให้สุดก่อน)

// ---------- Landmark ----------
export const LM = {
  nose: 0, leftEye: 2, rightEye: 5, leftEar: 7, rightEar: 8,
  leftShoulder: 11, rightShoulder: 12, leftElbow: 13, rightElbow: 14, leftWrist: 15, rightWrist: 16,
  leftHip: 23, rightHip: 24, leftKnee: 25, rightKnee: 26, leftAnkle: 27, rightAnkle: 28,
  leftHeel: 29, rightHeel: 30, leftFoot: 31, rightFoot: 32,
}
const SIDE = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
}
// ค่าวัดแต่ละชนิด = มุมที่จุดกลางของ 3 จุด (3-Point Joint Angle)
export const JOINT_POINTS = {
  elbow: ['shoulder', 'elbow', 'wrist'],
  knee: ['hip', 'knee', 'ankle'],
  hip: ['shoulder', 'hip', 'knee'],
  shoulder: ['hip', 'shoulder', 'elbow'],
}

const MIN_VISIBILITY = 0.5
// ท่าที่ไม่ใช่ท่ายืน: แขน/ขาฝั่งไกลกล้องถูกบัง และจุดข้อต่อจางลงตอนลงต่ำสุด จึงยอมรับ visibility ต่ำกว่า
export const NON_STANDING_MIN_VISIBILITY = 0.35
export const isHorizontal = (config) => config?.orientation === 'horizontal'
export const isNonStanding = (config) => config?.framing === 'torso'
const visibilityOf = (config) => (isNonStanding(config) ? NON_STANDING_MIN_VISIBILITY : MIN_VISIBILITY)
// EMA: ค่าใหม่ = เก่า + (วัดได้ - เก่า) × SMOOTHING
export const SMOOTHING = 0.45
// ต้องย้อนกลับจากจุดที่ลึกที่สุดเท่านี้ (% ของช่วง) ถึงถือว่ากลับตัว (กัน noise)
const TURN_BACK = 0.18
// ลงไปไม่ถึงเท่านี้ (% ของช่วง) = แค่ขยับตัว ไม่นับเป็นครั้ง
const ATTEMPT = 0.4
// ฟอร์มผิดติดกันกี่เฟรมถึงนับเป็นผิด (landmark กระตุกเฟรมเดียวไม่ปรับตก)
export const POSTURE_FAULT_FRAMES = 3

// มุมที่จุด b (องศา) ระหว่าง ba กับ bc
export function jointAngle(a, b, c) {
  const radians = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x))
  const degrees = (radians * 180) / Math.PI
  return degrees > 180 ? 360 - degrees : degrees
}

// มุมของเส้น a-b เทียบแนวดิ่ง: 0 = ตั้งตรง, 90 = นอนราบ
export function torsoLean(shoulder, hip) {
  return (Math.atan2(Math.abs(shoulder.x - hip.x), Math.abs(shoulder.y - hip.y)) * 180) / Math.PI
}

const visible = (point, min = MIN_VISIBILITY) => point && (point.visibility ?? 0) >= min
// x/y ของ MediaPipe เป็นสัดส่วนของกว้าง/สูงภาพ คูณ aspect ให้หน่วยแกนเท่ากันก่อนวัดมุม
const scaled = (point, aspect) => ({ x: point.x * aspect, y: point.y })

function sidePoints(landmarks, side, names, aspect, min = MIN_VISIBILITY) {
  const points = {}
  for (const name of names) {
    const point = landmarks[SIDE[side][name]]
    if (!visible(point, min)) return null
    points[name] = scaled(point, aspect)
  }
  return points
}

function sideScore(landmarks, side, names) {
  return names.reduce((sum, name) => sum + (landmarks[SIDE[side][name]]?.visibility ?? 0), 0)
}

// ความสูงเข่าเทียบสะโพก หน่วย = ความยาวลำตัวข้างเดียวกัน (ไม่ขึ้นกับระยะห่างจากกล้อง)
export function kneeLift(shoulder, hip, knee) {
  const torso = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y)
  return torso > 0.01 ? (knee.y - hip.y) / torso : null
}

// ค่าวัดของข้างเดียว
function measureSide(landmarks, side, metric, aspect, min = MIN_VISIBILITY) {
  if (metric === 'kneeLift') {
    const points = sidePoints(landmarks, side, ['shoulder', 'hip', 'knee'], aspect, min)
    return points ? kneeLift(points.shoulder, points.hip, points.knee) : null
  }
  if (metric === 'torsoTilt') {
    const points = sidePoints(landmarks, side, ['shoulder', 'hip'], aspect, min)
    return points ? torsoLean(points.shoulder, points.hip) : null
  }
  const names = JOINT_POINTS[metric]
  const points = sidePoints(landmarks, side, names, aspect, min)
  return points ? jointAngle(points[names[0]], points[names[1]], points[names[2]]) : null
}

// ค่าวัดของท่า: 'auto' = ข้างที่เห็นชัดกว่า, 'both' = เฉลี่ยสองข้าง (เห็นข้างเดียวก็ใช้ข้างนั้น)
// 'auto' = Best-Side: เลือกข้างที่ผลรวม visibility สูงกว่า ไม่บังคับให้เห็นครบสองข้าง
export function measure(landmarks, metric, side = 'auto', aspect = 1, min = MIN_VISIBILITY) {
  if (!landmarks) return null
  if (metric === 'wristSpread') {
    // ระยะข้อมือซ้าย-ขวา เทียบความกว้างไหล่ (กางแขน ≈ 3+, หุบมือชนกัน ≈ 0.3)
    const points = [LM.leftWrist, LM.rightWrist, LM.leftShoulder, LM.rightShoulder].map((index) => landmarks[index])
    if (!points.every((point) => visible(point, min))) return null
    const [lw, rw, ls, rs] = points.map((point) => scaled(point, aspect))
    const shoulders = Math.hypot(ls.x - rs.x, ls.y - rs.y)
    return shoulders > 0.01 ? Math.hypot(lw.x - rw.x, lw.y - rw.y) / shoulders : null
  }
  const left = measureSide(landmarks, 'left', metric, aspect, min)
  const right = measureSide(landmarks, 'right', metric, aspect, min)
  if (side === 'both') {
    if (left != null && right != null) return (left + right) / 2
    return left ?? right
  }
  if (left == null || right == null) return left ?? right
  const names = metric === 'torsoTilt' ? ['shoulder', 'hip'] : metric === 'kneeLift' ? ['shoulder', 'hip', 'knee'] : JOINT_POINTS[metric]
  return sideScore(landmarks, 'left', names) >= sideScore(landmarks, 'right', names) ? left : right
}

// ---------- Posture (ฟอร์มเบื้องต้น) ----------
// คืน { ok, value } ; value = ค่าที่ใช้ตัดสิน (ไว้ debug/ทดสอบ) ; เห็นจุดไม่ครบ = ok (ไม่ปรับตก)
export const POSTURE_RULES = {
  // ลำตัวก้มจากแนวดิ่งไม่เกิน 55° (squat ปกติก้มราว 45°)
  upright: { limit: 55, recover: 45 },
  // ไหล่-สะโพก-เข่า (เห็นเข่าไม่ชัดใช้ข้อเท้า) ต้องเกือบเป็นเส้นตรง (สะโพกไม่ตก/ไม่โด่ง)
  bodyLine: { limit: 150, recover: 158 },
  // ลำตัวเหวี่ยงจากแนวดิ่งไม่เกิน 20° (curl, ยกดัมเบล, ดันไหล่)
  noSwing: { limit: 20, recover: 14 },
}

function postureValue(landmarks, posture, aspect, min = MIN_VISIBILITY) {
  if (posture === 'bodyLine') {
    for (const end of ['knee', 'ankle']) {
      const names = ['shoulder', 'hip', end]
      const side = sideScore(landmarks, 'left', names) >= sideScore(landmarks, 'right', names) ? 'left' : 'right'
      const points = sidePoints(landmarks, side, names, aspect, min)
      if (points) return jointAngle(points.shoulder, points.hip, points[end])
    }
    return null
  }
  return measure(landmarks, 'torsoTilt', posture === 'noSwing' ? 'both' : 'auto', aspect, min)
}

// bodyLine: ค่ามาก = ดี ; upright/noSwing: ค่าน้อย = ดี ; hysteresis ไม่ให้กะพริบตอนอยู่ตรงขอบ
function postureBad(posture, value, wasBad) {
  const rule = POSTURE_RULES[posture]
  if (posture === 'bodyLine') return wasBad ? value < rule.recover : value < rule.limit
  return wasBad ? value > rule.recover : value > rule.limit
}

export const REP_STATUS = { PERFECT: 'PERFECT', TOO_SHALLOW: 'TOO_SHALLOW', BAD_POSTURE: 'BAD_POSTURE' }
// fault: 'range' (ลงไม่สุด) | 'posture' (ฟอร์มลำตัวผิด)
export const statusOfFault = (fault) => (fault === 'posture' ? REP_STATUS.BAD_POSTURE : REP_STATUS.TOO_SHALLOW)

// ---------- Rep / Alternate / Hold trackers ----------
// update(landmarks, aspect) -> {
//   mode: 'rep' | 'alternate' | 'hold'
//   totalReps, correctReps, incorrectReps, currentRepStatus,
//   phase: 'waiting' | 'ready' | 'down' | 'up'      waiting = ยังไม่อยู่ในท่าเริ่ม ; down = กำลังลง ; up = ลงสุดแล้ว กำลังกลับ
//   issue: null | 'range' | 'lockout' | 'posture'   คำแนะนำสด
//   progress: 0..1  ความลึกของท่า (1 = ถึง downAngle)
//   lastRep, tracking, angle, holdMs, inForm
// }
// summary() -> { mode, totalReps, correctReps, incorrectReps, accuracy, faultCounts, history, holdMs, activeMs }
export function createExerciseTracker(config) {
  if (config?.type === 'hold') return createHoldTracker(config)
  if (config?.type === 'alternate') return createAlternateTracker(config)
  return createRepTracker(config)
}

// Vertical Drop: ระยะแนวดิ่งไหล่-ข้อมือ เทียบตอนแขนเหยียด ; เหลือ <= 60% = ลงสุด (ไหล่ลงมาใกล้ระดับศอก), >= 85% = ขึ้นสุด
export const DROP_REST = 0.85
export const DROP_TARGET = 0.6
const DROP_TOP_DECAY = 0.999

// ระยะแนวดิ่ง |ข้อมือ.y - ไหล่.y| ของข้างที่กล้องเห็นชัดที่สุด
export function verticalGap(landmarks, min = MIN_VISIBILITY) {
  const names = ['shoulder', 'elbow', 'wrist']
  const side = sideScore(landmarks, 'left', names) >= sideScore(landmarks, 'right', names) ? 'left' : 'right'
  const shoulder = landmarks[SIDE[side].shoulder]
  const wrist = landmarks[SIDE[side].wrist]
  if (!visible(shoulder, min) || !visible(wrist, min)) return null
  return Math.abs(wrist.y - shoulder.y)
}

function createRepTracker(config) {
  const { joints, side = 'auto', posture = null } = config
  const metric = Array.isArray(joints) ? joints[0] : joints
  const minVis = visibilityOf(config)
  // rest = ค่าของท่าเริ่ม, target = ค่าของอีกฝั่ง ; dir = ทิศที่ค่าเปลี่ยนเมื่อลงไปหา target
  const startDown = config.startAt === 'down'
  const rest = startDown ? config.downAngle : config.upAngle
  const target = startDown ? config.upAngle : config.downAngle
  const dir = Math.sign(target - rest) || -1
  const span = Math.abs(target - rest)
  const progressOf = (value) => Math.min(1, Math.max(0, ((value - rest) * dir) / span))
  const hybrid = config.hybrid === 'verticalDrop'

  let correct = 0
  let incorrect = 0
  let phase = 'waiting'
  let angle = null
  let gap = null // ระยะแนวดิ่งไหล่-ข้อมือ (smooth แล้ว)
  let gapTop = null // ระยะตอนแขนเหยียด (ค่าสูงสุดล่าสุด ค่อย ๆ ลดลงเพื่อปรับตามตำแหน่งกล้อง)
  let progress = 0
  let left = {} // สัญญาณไหนลงไปเกิน ATTEMPT แล้วในครั้งนี้
  let deepest = 0 // progress สูงสุดของครั้งนี้
  let reached = false
  let rangeIssue = null
  let lockoutIssue = false
  let leastAfterReach = 1 // ตอนกลับ: progress ต่ำสุดที่ทำได้ (ไว้จับการไม่เหยียดสุดแล้วลงซ้ำ)
  let badPosture = false
  let postureFrames = 0
  let lastRep = null
  const history = []
  const faultCounts = { [REP_STATUS.TOO_SHALLOW]: 0, [REP_STATUS.BAD_POSTURE]: 0 }

  const postureFault = () => postureFrames >= POSTURE_FAULT_FRAMES
  const inRep = () => phase === 'down' || phase === 'up'
  const currentRepStatus = () => {
    if (inRep()) {
      if (postureFault()) return REP_STATUS.BAD_POSTURE
      if (rangeIssue) return REP_STATUS.TOO_SHALLOW
      return REP_STATUS.PERFECT
    }
    return lastRep?.status ?? REP_STATUS.PERFECT
  }
  const issue = () => {
    if (badPosture && postureFault()) return 'posture'
    if (rangeIssue) return 'range'
    if (lockoutIssue) return 'lockout'
    return null
  }

  const snapshot = (tracking) => ({
    mode: 'rep',
    totalReps: correct + incorrect,
    correctReps: correct,
    incorrectReps: incorrect,
    currentRepStatus: currentRepStatus(),
    phase,
    issue: issue(),
    progress,
    lastRep,
    tracking,
    angle,
    holdMs: 0,
    inForm: tracking,
  })

  const startRep = () => {
    phase = 'down'
    deepest = progress
    left = {}
    reached = false
    rangeIssue = null
    lockoutIssue = false
    leastAfterReach = 1
    postureFrames = 0
  }

  const completeRep = () => {
    const faults = []
    if (!reached) faults.push('range')
    if (postureFault()) faults.push('posture')
    const ok = faults.length === 0
    if (ok) correct += 1
    else incorrect += 1
    for (const fault of faults) faultCounts[statusOfFault(fault)] += 1
    const status = ok ? REP_STATUS.PERFECT : statusOfFault(faults[0])
    lastRep = { number: correct + incorrect, correct: ok, status, faults, depth: Math.round(deepest * 100) }
    history.push(lastRep)
    rangeIssue = null
    lockoutIssue = false
  }

  return {
    update(landmarks, aspect = 1) {
      const measured = landmarks ? measure(landmarks, metric, side, aspect, minVis) : null
      const measuredGap = hybrid && landmarks ? verticalGap(landmarks, minVis) : null
      // หลุดเฟรมชั่วคราวไม่ล้างสถานะ กลับเข้ากล้องแล้วนับต่อได้
      if (measured == null && measuredGap == null) return snapshot(false)

      // แต่ละสัญญาณ -> progress 0..1 (0 = ท่าเริ่ม, 1 = ถึงเกณฑ์ลงสุด)
      const levels = {}
      if (measured != null) {
        angle = angle == null ? measured : angle + (measured - angle) * SMOOTHING
        levels.angle = progressOf(angle)
      }
      if (measuredGap != null) {
        gap = gap == null ? measuredGap : gap + (measuredGap - gap) * SMOOTHING
        gapTop = gapTop == null ? gap : Math.max(gap, gapTop * DROP_TOP_DECAY)
        if (gapTop > 0.02) levels.drop = Math.min(1, Math.max(0, (DROP_REST - gap / gapTop) / (DROP_REST - DROP_TARGET)))
      }
      const values = Object.values(levels)
      if (!values.length) return snapshot(false)
      progress = Math.max(...values)
      const anyAtRest = values.some((value) => value <= 0)

      if (phase === 'waiting') {
        if (anyAtRest) phase = 'ready'
        return snapshot(true)
      }
      if (phase === 'ready') {
        if (progress > 0.08) startRep()
        else return snapshot(true)
      }

      // ฟอร์มลำตัว: นับเฟรมที่ผิดไว้ตัดสินตอนจบรอบ
      if (posture) {
        const value = postureValue(landmarks, posture, aspect, minVis)
        if (value != null) badPosture = postureBad(posture, value, badPosture)
        if (badPosture) postureFrames += 1
      }

      for (const [name, value] of Object.entries(levels)) if (value >= ATTEMPT) left[name] = true
      deepest = Math.max(deepest, progress)
      if (phase === 'down') {
        // เผื่อ 1% ของช่วง: ค่าที่ smooth แล้วเข้าใกล้เกณฑ์ (เช่น 110.5° เมื่อเกณฑ์ 110°) ถือว่าถึง
        if (progress >= 0.99) {
          phase = 'up'
          reached = true
          rangeIssue = null
          leastAfterReach = progress
        } else if (deepest >= ATTEMPT && progress < deepest - TURN_BACK) {
          // กลับตัวก่อนถึงเกณฑ์ = เตือนสด (รอบนี้จะนับเป็นทำผิดเมื่อกลับถึงท่าเริ่ม)
          rangeIssue = 'range'
        }
      } else {
        leastAfterReach = Math.min(leastAfterReach, progress)
        // ยังไม่เหยียด/ยืนสุดแต่ลงซ้ำ = เตือน "เหยียดให้สุด" (ยังไม่นับจนกว่าจะกลับถึง upAngle)
        if (leastAfterReach < 0.6 && progress > leastAfterReach + TURN_BACK) lockoutIssue = true
      }

      // ครบรอบ: สัญญาณที่ลงไปจริงกลับถึงท่าเริ่ม (อีกสัญญาณเพี้ยนค้างอยู่ก็นับได้) หรือทุกสัญญาณกลับถึงท่าเริ่ม
      const returned = Object.entries(levels).some(([name, value]) => left[name] && value <= 0)
      if (returned || values.every((value) => value <= 0)) {
        if (deepest >= ATTEMPT) completeRep()
        phase = 'ready'
        badPosture = false
      }
      return snapshot(true)
    },
    summary: () => summarize('rep', correct, incorrect, faultCounts, history),
  }
}

// นับจังหวะซ้าย-ขวา: แต่ละข้างต้องลงผ่าน downAngle แล้วกลับผ่าน upAngle ก่อนนับข้างนั้นซ้ำ
// alternate: true = ต้องสลับข้าง (ยกเข่าซ้ำข้างเดิมไม่นับ)
// ยกเกิน ATTEMPT แต่ไม่ถึง downAngle แล้วกลับท่าเริ่ม = นับเป็นครั้งที่ผิด (TOO_SHALLOW) ; ต่ำกว่านั้น = แค่ขยับตัว
function createAlternateTracker(config) {
  const { joints, downAngle, upAngle, alternate = true } = config
  const metric = Array.isArray(joints) ? joints[0] : joints
  const minVis = visibilityOf(config)
  const dir = Math.sign(downAngle - upAngle) || -1
  const span = Math.abs(downAngle - upAngle)
  const progressOf = (value) => Math.min(1, Math.max(0, ((value - upAngle) * dir) / span))
  // peak/rawPeak = จุดสูงสุดของจังหวะนี้ (ค่า smooth / ค่าที่วัดได้จริง)
  const sides = {
    left: { angle: null, armed: false, peak: 0, rawPeak: 0 },
    right: { angle: null, armed: false, peak: 0, rawPeak: 0 },
  }
  let correct = 0
  let incorrect = 0
  const history = []
  const faultCounts = { [REP_STATUS.TOO_SHALLOW]: 0, [REP_STATUS.BAD_POSTURE]: 0 }
  let lastSide = null
  let progress = 0
  let shownAngle = null
  let lastRep = null
  let tracking = false
  let phase = 'waiting'

  const snapshot = () => ({
    mode: 'alternate',
    totalReps: correct + incorrect,
    correctReps: correct,
    incorrectReps: incorrect,
    currentRepStatus: lastRep?.status ?? REP_STATUS.PERFECT,
    phase,
    issue: null,
    progress,
    lastRep,
    tracking,
    angle: shownAngle,
    holdMs: 0,
    inForm: tracking,
  })

  const countRep = (side, ok) => {
    if (ok) correct += 1
    else {
      incorrect += 1
      faultCounts[REP_STATUS.TOO_SHALLOW] += 1
    }
    lastSide = side
    lastRep = {
      number: correct + incorrect,
      correct: ok,
      status: ok ? REP_STATUS.PERFECT : REP_STATUS.TOO_SHALLOW,
      faults: ok ? [] : ['range'],
      side,
    }
    history.push(lastRep)
  }

  return {
    update(landmarks, aspect = 1) {
      tracking = false
      progress = 0
      for (const name of ['left', 'right']) {
        const state = sides[name]
        const measured = landmarks ? measureSide(landmarks, name, metric, aspect, minVis) : null
        if (measured == null) continue
        tracking = true
        state.angle = state.angle == null ? measured : state.angle + (measured - state.angle) * SMOOTHING
        const p = progressOf(state.angle)
        if (p >= progress) {
          progress = p
          shownAngle = state.angle
        }
        const canCount = !alternate || lastSide !== name
        if (p <= 0) {
          // กลับถึงท่าเริ่มโดยยังไม่ได้นับ: ยกไม่ถึงเกณฑ์ = ผิด ; ทำเร็วจนค่า smooth ตามไม่ทันแต่ค่าจริงถึงเกณฑ์ = ถูก
          if (state.armed && state.peak >= ATTEMPT && canCount) countRep(name, state.rawPeak >= 1)
          state.armed = true // พร้อมนับข้างนี้
          state.peak = 0
          state.rawPeak = 0
        } else {
          state.peak = Math.max(state.peak, p)
          state.rawPeak = Math.max(state.rawPeak, progressOf(measured))
          if (state.armed && p >= 1 && canCount) {
            state.armed = false
            countRep(name, true)
          }
        }
      }
      if (tracking && phase === 'waiting' && (sides.left.armed || sides.right.armed)) phase = 'ready'
      if (phase !== 'waiting') phase = progress >= 1 ? 'up' : progress > 0.08 ? 'down' : 'ready'
      return snapshot()
    },
    summary: () => summarize('alternate', correct, incorrect, faultCounts, history),
  }
}

// ท่าค้างนิ่ง: เวลาเดินเฉพาะเฟรมที่ฟอร์มถูกต้อง (now() ส่งเข้ามาได้เพื่อทดสอบ)
// formOk: posture 'bodyLine' = ลำตัวตรง + ลำตัวเกือบขนานพื้น (Plank) ; null = แค่เห็นตัวครบ (Yoga)
// ลำตัวเอียงจากแนวดิ่งอย่างน้อยเท่านี้ถึงเป็นท่า plank (ยืนตรงแล้วไหล่-สะโพก-เข่าเป็นเส้นตรงไม่นับเวลา)
export const HOLD_HORIZONTAL_MIN = 45
const HOLD_MAX_GAP_MS = 500 // เฟรมห่างกันเกินนี้ (แท็บค้าง) ไม่นับเวลาช่วงนั้น
function createHoldTracker(config, now = () => performance.now()) {
  const { posture = null } = config
  const minVis = visibilityOf(config)
  let holdMs = 0
  let lastAt = null
  let inForm = false
  let badPosture = false
  let issue = null

  const snapshot = (tracking) => ({
    mode: 'hold',
    totalReps: 0,
    correctReps: 0,
    incorrectReps: 0,
    currentRepStatus: REP_STATUS.PERFECT,
    phase: inForm ? 'down' : 'ready',
    issue,
    progress: inForm ? 1 : 0,
    lastRep: null,
    tracking,
    angle: null,
    holdMs,
    inForm,
  })

  return {
    update(landmarks, aspect = 1, at = now()) {
      const torso = landmarks ? measure(landmarks, 'torsoTilt', 'auto', aspect, minVis) : null
      if (torso == null) {
        inForm = false
        lastAt = null
        issue = null
        return snapshot(false)
      }
      let ok = true
      issue = null
      if (posture === 'bodyLine') {
        const line = postureValue(landmarks, 'bodyLine', aspect, minVis)
        if (line != null) badPosture = postureBad('bodyLine', line, badPosture)
        if (torso < HOLD_HORIZONTAL_MIN) {
          ok = false
          issue = 'position'
        } else if (badPosture) {
          ok = false
          issue = 'posture'
        }
      }
      if (ok && inForm && lastAt != null) holdMs += Math.min(at - lastAt, HOLD_MAX_GAP_MS)
      inForm = ok
      lastAt = at
      return snapshot(true)
    },
    summary: () => ({ ...summarize('hold', 0, 0, { [REP_STATUS.TOO_SHALLOW]: 0, [REP_STATUS.BAD_POSTURE]: 0 }, []), holdMs }),
  }
}

function summarize(mode, correct, incorrect, faultCounts, history) {
  const total = correct + incorrect
  return {
    mode,
    totalReps: total,
    correctReps: correct,
    incorrectReps: incorrect,
    accuracy: total ? Math.round((correct / total) * 100) : 0,
    faultCounts: { ...faultCounts },
    history: history.map((rep) => ({ ...rep, faults: [...rep.faults] })),
    holdMs: 0,
  }
}

// ---------- Smart Camera Framing ----------
// ตรวจว่ากล้องเห็นตัวครบและระยะพอดีหรือไม่ (แบบหน้าจอสแกนใบหน้าของแอปธนาคาร)
// status: 'noBody' | 'tooClose' | 'tooFar' | 'offCenter' | 'ok'
// size = span ของกรอบร่างกาย = ด้านที่ยาวกว่าระหว่างแกน X และ Y (ยืน = ความสูง, นอนราบ = ความกว้าง)
//        ไม่วัดแค่แกน Y จึงใช้ได้ทั้งท่ายืนและท่านอน
export const FRAMING = {
  minVisibility: 0.65,
  edge: 0.05,
  tooClose: 0.9,
  tooFar: 0.45,
  // เข้า 'ok' ได้เมื่ออยู่ในช่วงพอดี 60-85% ; อยู่ใน ok แล้วหลุดเมื่อออกนอก 45-90% (ไม่กะพริบตอนขยับตัว)
  idealMin: 0.6,
  idealMax: 0.85,
  center: 0.22,
}
const HEAD = [LM.nose, LM.leftEye, LM.rightEye, LM.leftEar, LM.rightEar]
const FEET = [LM.leftAnkle, LM.rightAnkle, LM.leftHeel, LM.rightHeel, LM.leftFoot, LM.rightFoot]
const HIPS = [LM.leftHip, LM.rightHip]
const BODY = [LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip]
// ท่าที่ไม่ใช่ท่ายืน: เกณฑ์ visibility ของจุดที่ต้องเห็น
export const TORSO_FRAMING_VISIBILITY = 0.35
// แขน/ขาที่ออกแรง (ต้องเห็นในกรอบ) ตามข้อต่อที่วัด
const LIMB = {
  elbow: ['elbow', 'wrist'],
  knee: ['knee', 'ankle'],
  hip: ['knee'],
  shoulder: ['elbow'],
  torsoTilt: [],
  wristSpread: ['wrist'],
  kneeLift: ['knee'],
}
export const limbOf = (config) => LIMB[Array.isArray(config?.joints) ? config.joints[0] : config?.joints] ?? []

const boxOf = (points) => {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}
const spanOf = (box) => Math.max(box.bottom - box.top, box.right - box.left)

export function assessFraming(landmarks, { framing = 'full', limb = [], wasOk = false } = {}) {
  if (!landmarks?.length) return { status: 'noBody', size: 0, box: null }
  if (framing === 'torso') return assessTorso(landmarks, limb)
  const seen = (index) => (landmarks[index]?.visibility ?? 0) >= FRAMING.minVisibility
  const bodySeen = BODY.filter(seen)
  if (bodySeen.length < 2) return { status: 'noBody', size: 0, box: null }

  const ends = framing === 'upper' ? HIPS : FEET
  const headSeen = HEAD.filter(seen)
  const endSeen = ends.filter(seen)
  const box = boxOf([...headSeen, ...bodySeen, ...endSeen].map((index) => landmarks[index]))
  const size = spanOf(box)
  const result = (status) => ({ status, size, box })

  // หัวหรือเท้าหลุดขอบ / มองไม่เห็น / ตัวใหญ่เกินจอ = ใกล้เกินไป
  const cut =
    !headSeen.length ||
    !endSeen.length ||
    box.top < FRAMING.edge ||
    box.bottom > 1 - FRAMING.edge ||
    box.left < FRAMING.edge / 2 ||
    box.right > 1 - FRAMING.edge / 2
  const max = wasOk ? FRAMING.tooClose : FRAMING.idealMax
  const min = wasOk ? FRAMING.tooFar : FRAMING.idealMin
  if (cut || size > max) return result('tooClose')
  if (size < min) return result('tooFar')
  const centerX = (box.left + box.right) / 2
  if (Math.abs(centerX - 0.5) > FRAMING.center) return result('offCenter')
  return result('ok')
}

// ท่าที่ไม่ใช่ท่ายืน (นอน/นั่ง/ห้อยตัว/ท่าพื้น): ไม่บังคับเห็นหัวจรดเท้า และไม่เช็กขนาดตัว
// ขอแค่ศีรษะ + ไหล่ สะโพก และแขน/ขาที่ออกแรงของข้างที่กล้องเห็นชัดที่สุด อยู่ในจอ (visibility > 0.35) = พร้อมนับทันที
function assessTorso(landmarks, limb) {
  const seen = (index) => (landmarks[index]?.visibility ?? 0) > TORSO_FRAMING_VISIBILITY
  const names = ['shoulder', 'hip', ...limb]
  const score = (side) => names.reduce((sum, name) => sum + (landmarks[SIDE[side][name]]?.visibility ?? 0), 0)
  const side = score('left') >= score('right') ? 'left' : 'right'
  const torso = [SIDE[side].shoulder, SIDE[side].hip]
  if (!torso.every(seen)) return { status: 'noBody', size: 0, box: null }

  const headSeen = HEAD.filter(seen)
  const required = [...torso, ...limb.map((name) => SIDE[side][name])]
  const box = boxOf([...headSeen, ...required.filter(seen)].map((index) => landmarks[index]))
  const result = (status) => ({ status, size: spanOf(box), box })
  const inside = (index) => {
    const { x, y } = landmarks[index]
    return x >= 0 && x <= 1 && y >= 0 && y <= 1
  }
  // ศีรษะหรือแขน/ขาที่ออกแรงหลุดจอ = ถอยหลังอีกนิด
  if (!headSeen.length || !required.every((index) => seen(index) && inside(index))) return result('tooClose')
  return result('ok')
}

// ตัวกรองสถานะกรอบ: ต้องได้ผลเดิมติดกัน `frames` เฟรมถึงเปลี่ยน (landmark กระตุกเฟรมเดียวไม่หยุดนับ)
// รับ trackingConfig ของท่า (ใช้ framing และข้อต่อที่วัด)
export function createFramingGuard({ framing = 'full', joints, frames = 6 } = {}) {
  const limb = limbOf({ joints })
  let status = 'noBody'
  let candidate = null
  let streak = 0
  return {
    update(landmarks) {
      const next = assessFraming(landmarks, { framing, limb, wasOk: status === 'ok' }).status
      if (next === status) {
        candidate = null
        streak = 0
      } else if (next === candidate) {
        streak += 1
        if (streak >= frames) {
          status = next
          candidate = null
          streak = 0
        }
      } else {
        candidate = next
        streak = 1
      }
      return status
    },
    get status() {
      return status
    },
  }
}

// ---------- Presets ต่อกลุ่มท่า (ใช้สร้าง trackingConfig ใน exerciseCatalog.js) ----------
const preset = (base) => (overrides = {}) => ({
  startAt: 'up',
  side: 'auto',
  posture: null,
  framing: 'full',
  orientation: 'vertical',
  ...base,
  ...overrides,
})

export const TRACKING_PRESETS = {
  // ดัน: ศอกพับ < 110° แล้วดันขึ้นเกิน 150° (ยืดหยุ่นตามสรีระจริง)
  push: preset({ type: 'rep', group: 'push', joints: ['elbow'], downAngle: 110, upAngle: 150, cameraAngle: 'side' }),
  // ดึง: ดึงเข้ามาจนศอก < 75° แล้วปล่อยแขนตึง > 155°
  pull: preset({ type: 'rep', group: 'pull', joints: ['elbow'], downAngle: 75, upAngle: 155, cameraAngle: 'side' }),
  // ย่อขา: เข่า < 95° แล้วยืนตรง > 165°
  knee: preset({ type: 'rep', group: 'knee', joints: ['knee'], downAngle: 95, upAngle: 165, cameraAngle: 'side' }),
  // พับสะโพก: สะโพก < 110° แล้วดันกลับล็อกตรง > 165°
  hinge: preset({ type: 'rep', group: 'hinge', joints: ['hip'], downAngle: 110, upAngle: 165, cameraAngle: 'side' }),
  // หน้าท้อง: พับลำตัว/ยกขา (มุมไหล่-สะโพก-เข่า)
  core: preset({ type: 'rep', group: 'core', joints: ['hip'], downAngle: 105, upAngle: 145, cameraAngle: 'side' }),
  // ยกแขน: มุมสะโพก-ไหล่-ศอก (แขนแนบลำตัว ≈ 15°, ชูเหนือหัว ≈ 170°)
  raise: preset({ type: 'rep', group: 'raise', joints: ['shoulder'], downAngle: 30, upAngle: 80, startAt: 'down', side: 'both', cameraAngle: 'front' }),
  // คาร์ดิโอสลับซ้าย-ขวา
  cardio: preset({ type: 'alternate', group: 'cardio', joints: ['hip'], downAngle: 120, upAngle: 155, cameraAngle: 'side', alternate: true }),
  // ค้างนิ่ง
  hold: preset({ type: 'hold', group: 'hold', joints: ['shoulder', 'hip', 'ankle'], downAngle: null, upAngle: null, cameraAngle: 'side' }),
}

// มุมข้อต่อที่แสดงบนจอ -> key ของ i18n camera.joints.*
export const jointLabelKey = (config) => {
  const metric = Array.isArray(config?.joints) ? config.joints[0] : config?.joints
  return config?.type === 'hold' ? null : metric
}
