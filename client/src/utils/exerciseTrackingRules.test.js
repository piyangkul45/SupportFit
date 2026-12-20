// ทดสอบ Universal Rep Counter Engine, ตัวจับเวลาท่าค้าง, การตรวจระยะกล้อง และเสียงโค้ช ด้วย landmark จำลอง (ไม่ใช้กล้อง)
// รัน: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EXERCISES, findExercise } from './exerciseCatalog.js'
import {
  REP_STATUS,
  assessFraming,
  createExerciseTracker,
  createFramingGuard,
  jointAngle,
  torsoLean,
} from './exerciseTrackingRules.js'
import { createVoiceCoach } from './speech.js'

const configOf = (name) => findExercise(name).trackingConfig
const blank = () => Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }))
const place = (landmarks, points, visibility = 0.9) => {
  for (const [index, point] of Object.entries(points)) landmarks[index] = { ...point, visibility }
  return landmarks
}
// จุด a และ c รอบจุดกลาง b ให้มุมที่ b = angle องศา (ba ชี้ขึ้น)
function triple(center, angle, length = 0.2) {
  const radians = (angle * Math.PI) / 180
  return [
    { x: center.x, y: center.y - length },
    center,
    { x: center.x + length * Math.sin(radians), y: center.y - length * Math.cos(radians) },
  ]
}

// Squat ด้านข้าง: มุมเข่า + มุมลำตัว (ข้างซ้าย)
function squatPose({ knee, lean = 0 }) {
  const ankle = { x: 0.5, y: 0.9 }
  const kneePoint = { x: 0.5, y: 0.7 }
  const radians = (knee * Math.PI) / 180
  const hip = { x: kneePoint.x + 0.2 * Math.sin(radians), y: kneePoint.y + 0.2 * Math.cos(radians) }
  const leanRadians = (lean * Math.PI) / 180
  const shoulder = { x: hip.x + 0.3 * Math.sin(leanRadians), y: hip.y - 0.3 * Math.cos(leanRadians) }
  return place(blank(), { 11: shoulder, 23: hip, 25: kneePoint, 27: ankle })
}

// ศอกด้านซ้าย (ไหล่-ศอก-ข้อมือ) + ลำตัวตรง ; hip ใช้ตรวจ noSwing/bodyLine
function elbowPose(angle, extra = {}) {
  const [shoulder, elbow, wrist] = triple({ x: 0.5, y: 0.4 }, angle)
  return place(blank(), { 11: shoulder, 13: elbow, 15: wrist, 23: { x: 0.5, y: 0.75 }, 27: { x: 0.5, y: 0.95 }, ...extra })
}

// สะโพกด้านซ้าย (ไหล่-สะโพก-เข่า)
function hipPose(angle) {
  const [shoulder, hip, knee] = triple({ x: 0.5, y: 0.5 }, angle, 0.25)
  return place(blank(), { 11: shoulder, 23: hip, 25: knee, 27: { x: knee.x, y: knee.y + 0.2 } })
}

// ค่อย ๆ เปลี่ยนค่าทีละเฟรมเหมือนวิดีโอจริง แล้วค้างไว้ คืนสถานะสุดท้าย
function play(tracker, poseOf, keyValues) {
  let state
  let previous = keyValues[0]
  for (const target of keyValues) {
    for (let step = 1; step <= 8; step++) state = tracker.update(poseOf(previous + ((target - previous) * step) / 8))
    for (let hold = 0; hold < 6; hold++) state = tracker.update(poseOf(target))
    previous = target
  }
  return state
}

test('jointAngle and torsoLean measure degrees', () => {
  assert.equal(Math.round(jointAngle({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })), 90)
  assert.equal(Math.round(jointAngle({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 0, y: -1 })), 180)
  assert.equal(Math.round(torsoLean({ x: 0, y: 0 }, { x: 0, y: 1 })), 0)
  assert.equal(Math.round(torsoLean({ x: 1, y: 0 }, { x: 0, y: 1 })), 45)
  const [a, b, c] = triple({ x: 0.5, y: 0.5 }, 70)
  assert.equal(Math.round(jointAngle(a, b, c)), 70)
})

test('all 15 essential exercises have a valid trackingConfig', () => {
  assert.equal(EXERCISES.length, 15)
  for (const { name, trackingConfig: config } of EXERCISES) {
    assert.ok(config, `${name} has trackingConfig`)
    assert.ok(['rep', 'hold', 'alternate'].includes(config.type), `${name} type`)
    assert.ok(['side', 'front'].includes(config.cameraAngle), `${name} cameraAngle`)
    assert.ok(Array.isArray(config.joints) && config.joints.length, `${name} joints`)
    if (config.type !== 'hold') {
      assert.equal(typeof config.downAngle, 'number', `${name} downAngle`)
      assert.equal(typeof config.upAngle, 'number', `${name} upAngle`)
      assert.notEqual(config.downAngle, config.upAngle, `${name} thresholds differ`)
    }
    // ทุกท่าสร้างตัวนับได้และรับเฟรมว่างได้
    assert.equal(createExerciseTracker(config).update(null).tracking, false)
  }
  assert.equal(configOf('Plank').type, 'hold')
  assert.equal(configOf('High Knees').type, 'alternate')
  assert.equal(configOf('Push Up').group, 'push')
  assert.equal(configOf('Overhead Press').cameraAngle, 'front')
})

test('squat: a deep, upright rep counts as correct only after standing back up', () => {
  const tracker = createExerciseTracker(configOf('Squat'))
  const down = play(tracker, (knee) => squatPose({ knee }), [175, 85])
  assert.equal(down.phase, 'up') // ลงสุดแล้ว กำลังกลับ
  assert.equal(down.totalReps, 0)
  assert.equal(down.progress, 1)
  const state = play(tracker, (knee) => squatPose({ knee }), [85, 175])
  assert.equal(state.totalReps, 1)
  assert.equal(state.correctReps, 1)
  assert.equal(state.lastRep.status, REP_STATUS.PERFECT)
  assert.equal(play(tracker, (knee) => squatPose({ knee }), [175, 85, 175, 85, 175]).correctReps, 3)
})

test('squat: a shallow rep is counted as incorrect with a live "go lower" cue', () => {
  const tracker = createExerciseTracker(configOf('Squat'))
  const turning = play(tracker, (knee) => squatPose({ knee }), [175, 115, 150])
  assert.equal(turning.issue, 'range')
  assert.equal(turning.currentRepStatus, REP_STATUS.TOO_SHALLOW)
  const state = play(tracker, (knee) => squatPose({ knee }), [150, 175])
  assert.equal(state.totalReps, 1)
  assert.equal(state.correctReps, 0)
  assert.equal(state.incorrectReps, 1)
  assert.deepEqual(state.lastRep.faults, ['range'])
  assert.equal(state.issue, null)
})

test('squat: small wobbles while standing do not count', () => {
  const tracker = createExerciseTracker(configOf('Squat'))
  assert.equal(play(tracker, (knee) => squatPose({ knee }), [175, 155, 175, 150, 175]).totalReps, 0)
})

test('squat: leaning the torso too far is a posture fault', () => {
  const tracker = createExerciseTracker(configOf('Squat'))
  const state = play(tracker, (knee) => squatPose({ knee, lean: 70 }), [175, 85, 175])
  assert.equal(state.totalReps, 1)
  assert.equal(state.incorrectReps, 1)
  assert.ok(state.lastRep.faults.includes('posture'))
  assert.equal(tracker.summary().faultCounts[REP_STATUS.BAD_POSTURE], 1)
})

test('push: elbow below 110° then above 150° counts one rep', () => {
  const tracker = createExerciseTracker(configOf('Bench Press'))
  const state = play(tracker, elbowPose, [170, 80, 170, 80, 170])
  assert.equal(state.correctReps, 2)
  const partial = play(createExerciseTracker(configOf('Bench Press')), elbowPose, [170, 125, 170])
  assert.equal(partial.correctReps, 0)
  assert.equal(partial.incorrectReps, 1)
})

test('push: not locking out and going down again warns to extend fully', () => {
  const tracker = createExerciseTracker(configOf('Bench Press'))
  const state = play(tracker, elbowPose, [170, 80, 130, 85])
  assert.equal(state.issue, 'lockout')
  assert.equal(state.totalReps, 0)
  assert.equal(play(tracker, elbowPose, [85, 170]).correctReps, 1)
})

test('pull: bicep curl counts when the elbow closes below 75° and re-extends past 155°', () => {
  const tracker = createExerciseTracker(configOf('Bicep Curl'))
  assert.equal(play(tracker, elbowPose, [170, 60, 170, 60, 170]).correctReps, 2)
  const short = createExerciseTracker(configOf('Bicep Curl'))
  assert.equal(play(short, elbowPose, [170, 90, 170]).correctReps, 0)
})

test('startAt down: deadlift from the floor counts each lockout and return', () => {
  const tracker = createExerciseTracker(configOf('Deadlift'))
  const locked = play(tracker, hipPose, [95, 172])
  assert.equal(locked.totalReps, 0)
  assert.equal(play(tracker, hipPose, [172, 95, 172, 95]).correctReps, 2)
})

test('alternate: high knees counts left/right knees reaching waist height (front camera), not the same side twice', () => {
  const tracker = createExerciseTracker(configOf('High Knees'))
  // กล้องหน้า: เข่า (y) ต่ำกว่าสะโพก 0.26 = ยืน (0.87 ของลำตัว) ; 0.03 = เข่าถึงระดับเอว
  const legs = (left, right) =>
    place(blank(), {
      11: { x: 0.45, y: 0.3 }, 12: { x: 0.55, y: 0.3 }, 23: { x: 0.46, y: 0.6 }, 24: { x: 0.54, y: 0.6 },
      25: { x: 0.46, y: 0.6 + left }, 26: { x: 0.54, y: 0.6 + right },
    })
  const drive = (side) => {
    for (let frame = 0; frame < 8; frame++) tracker.update(legs(0.26, 0.26))
    let state
    for (let frame = 0; frame < 8; frame++) state = tracker.update(side === 'left' ? legs(0.03, 0.26) : legs(0.26, 0.03))
    return state
  }
  drive('left')
  drive('right')
  assert.equal(drive('left').totalReps, 3)
  assert.equal(drive('left').totalReps, 3) // ซ้ายซ้ำไม่นับ
  assert.equal(drive('right').totalReps, 4)
  assert.equal(tracker.summary().accuracy, 100)
})

test('alternate: a high knee that stays below waist height is counted as incorrect once the leg returns', () => {
  const tracker = createExerciseTracker(configOf('High Knees'))
  const hold = (left, right, frames = 8) => {
    let state
    for (let frame = 0; frame < frames; frame++) {
      state = tracker.update(
        place(blank(), {
          11: { x: 0.45, y: 0.3 }, 12: { x: 0.55, y: 0.3 }, 23: { x: 0.46, y: 0.6 }, 24: { x: 0.54, y: 0.6 },
          25: { x: 0.46, y: 0.6 + left }, 26: { x: 0.54, y: 0.6 + right },
        })
      )
    }
    return state
  }
  hold(0.26, 0.26)
  assert.equal(hold(0.16, 0.26).totalReps, 0) // ขยับเล็กน้อย (< 40% ของช่วง)
  assert.equal(hold(0.26, 0.26).totalReps, 0)
  assert.equal(hold(0.12, 0.26).totalReps, 0) // ยกครึ่งทาง ยังไม่ตัดสินจนกว่าขาจะกลับลง
  const bad = hold(0.26, 0.26)
  assert.deepEqual([bad.totalReps, bad.correctReps, bad.incorrectReps], [1, 0, 1])
  assert.equal(bad.lastRep.status, REP_STATUS.TOO_SHALLOW)
  hold(0.26, 0.03)
  assert.equal(hold(0.26, 0.26).correctReps, 1) // ครั้งที่ถูกไม่ถูกนับซ้ำตอนขากลับลง
  // ยกเร็ว: ค่า smooth ยังไม่ถึงเกณฑ์แต่เข่าถึงระดับเอวจริง = ถูก
  hold(0.03, 0.26, 2)
  assert.equal(hold(0.26, 0.26).correctReps, 2)
  const { totalReps, accuracy, faultCounts, history } = tracker.summary()
  assert.deepEqual([totalReps, accuracy, faultCounts.TOO_SHALLOW, history.length], [3, 67, 1, 3])
})

test('hold: plank timer runs only while the body line is straight and horizontal', () => {
  const tracker = createExerciseTracker(configOf('Plank'))
  const plank = (hipY) => place(blank(), { 11: { x: 0.2, y: 0.5 }, 23: { x: 0.5, y: hipY }, 27: { x: 0.8, y: 0.5 } })
  let at = 0
  const run = (pose, frames) => {
    let state
    for (let frame = 0; frame < frames; frame++) state = tracker.update(pose, 1, (at += 100))
    return state
  }
  const good = run(plank(0.5), 21)
  assert.equal(good.inForm, true)
  assert.equal(Math.round(good.holdMs), 2000)
  const sag = run(plank(0.62), 10)
  assert.equal(sag.inForm, false)
  assert.equal(sag.issue, 'posture')
  assert.equal(Math.round(sag.holdMs), 2000) // หยุดเวลา
  // ยืนขึ้น (ลำตัวตั้ง) = ไม่ใช่ท่า plank
  const standing = run(place(blank(), { 11: { x: 0.5, y: 0.3 }, 23: { x: 0.5, y: 0.55 }, 27: { x: 0.5, y: 0.9 } }), 5)
  assert.equal(standing.issue, 'position')
  // ออกนอกกล้อง = หยุดเวลา แล้วกลับมาจับเวลาต่อจากเดิม
  assert.equal(tracker.update(null, 1, (at += 5000)).tracking, false)
  const back = run(plank(0.5), 11)
  assert.equal(Math.round(back.holdMs), 3000)
  assert.equal(tracker.summary().mode, 'hold')
})

// ร่างกายยืนตรง: หัว y=top, เท้า y=bottom, อยู่กลางที่ x
function standing({ top = 0.15, bottom = 0.85, x = 0.5, visibility = 0.95 } = {}) {
  const at = (fraction) => top + (bottom - top) * fraction
  const landmarks = blank()
  const points = {
    0: { x, y: top }, 2: { x: x - 0.01, y: top - 0.01 }, 5: { x: x + 0.01, y: top - 0.01 }, 7: { x: x - 0.03, y: top }, 8: { x: x + 0.03, y: top },
    11: { x: x - 0.08, y: at(0.2) }, 12: { x: x + 0.08, y: at(0.2) }, 23: { x: x - 0.05, y: at(0.5) }, 24: { x: x + 0.05, y: at(0.5) },
    27: { x: x - 0.05, y: at(0.97) }, 28: { x: x + 0.05, y: at(0.97) }, 29: { x: x - 0.05, y: bottom }, 30: { x: x + 0.05, y: bottom },
    31: { x: x - 0.02, y: bottom }, 32: { x: x + 0.02, y: bottom },
  }
  return place(landmarks, points, visibility)
}

test('framing: full body at 60–85% of the screen is ok', () => {
  assert.equal(assessFraming(standing()).status, 'ok')
  assert.equal(assessFraming(null).status, 'noBody')
  assert.equal(assessFraming(blank()).status, 'noBody')
})

test('framing: head or feet cut off, or body too big, means step back', () => {
  assert.equal(assessFraming(standing({ top: 0.02, bottom: 0.8 })).status, 'tooClose')
  assert.equal(assessFraming(standing({ top: 0.1, bottom: 0.98 })).status, 'tooClose')
  assert.equal(assessFraming(standing({ visibility: 0.5 })).status, 'noBody')
  const noFeet = standing()
  for (const index of [27, 28, 29, 30, 31, 32]) noFeet[index].visibility = 0.3
  assert.equal(assessFraming(noFeet).status, 'tooClose')
  // ท่าบนเครื่อง (framing: upper) ไม่ต้องเห็นเท้า
  assert.equal(assessFraming(noFeet, { framing: 'upper' }).status, 'tooFar')
})

test('framing: a small body means come closer, off to the side means re-center', () => {
  assert.equal(assessFraming(standing({ top: 0.4, bottom: 0.8 })).status, 'tooFar')
  assert.equal(assessFraming(standing({ x: 0.8 })).status, 'offCenter')
  // อยู่ใน ok แล้ว ขยับเล็กน้อย (55%) ยังพอดี ; ยังไม่ ok ต้องเข้า 60% ก่อน
  assert.equal(assessFraming(standing({ top: 0.25, bottom: 0.8 }), { wasOk: true }).status, 'ok')
  assert.equal(assessFraming(standing({ top: 0.25, bottom: 0.8 })).status, 'tooFar')
})

test('framing guard switches status only after several stable frames', () => {
  const guard = createFramingGuard({ frames: 3 })
  assert.equal(guard.update(standing()), 'noBody')
  assert.equal(guard.update(standing()), 'noBody')
  assert.equal(guard.update(standing()), 'ok')
  assert.equal(guard.update(null), 'ok') // หลุดเฟรมเดียวไม่หยุดนับ
  assert.equal(guard.update(standing()), 'ok')
})

test('voice coach: guidance has a cooldown, counts always speak, mute silences', () => {
  let clock = 0
  const said = []
  let stopped = 0
  const coach = createVoiceCoach({ cooldownMs: 3800, now: () => clock, say: (text) => said.push(text), stop: () => stopped++ })
  assert.equal(coach.guide('ถอยหลัง'), true)
  clock = 1000
  assert.equal(coach.guide('เข้ามาใกล้'), false)
  clock = 4000
  assert.equal(coach.guide('เข้ามาใกล้'), true)
  clock = 9000
  assert.equal(coach.guide('เข้ามาใกล้'), false) // ข้อความเดิมรอ 2 เท่า
  clock = 12000
  assert.equal(coach.guide('เข้ามาใกล้'), true)
  assert.equal(coach.count('1'), true)
  assert.equal(coach.count('2'), true)
  coach.setMuted(true)
  assert.equal(stopped, 1)
  assert.equal(coach.count('3'), false)
  assert.equal(coach.guide('ถอยหลัง'), false)
  assert.deepEqual(said, ['ถอยหลัง', 'เข้ามาใกล้', 'เข้ามาใกล้', '1', '2'])
})

// ท่าพื้นมองจากด้านข้าง: ข้างซ้ายหันเข้ากล้อง ข้างขวาถูกบัง ; เท้าอยู่นอกจอได้
function floorPose({ near = 0.6, head = 0.6, feet = 0, wristX = 0.3 } = {}) {
  const landmarks = blank()
  place(landmarks, { 0: { x: 0.15, y: 0.55 }, 7: { x: 0.17, y: 0.54 } }, head)
  place(landmarks, { 11: { x: 0.3, y: 0.55 }, 13: { x: 0.3, y: 0.65 }, 15: { x: wristX, y: 0.75 }, 23: { x: 0.65, y: 0.58 }, 25: { x: 0.85, y: 0.62 } }, near)
  place(landmarks, { 27: { x: 1.05, y: 0.66 }, 12: { x: 0.3, y: 0.55 }, 14: { x: 0.3, y: 0.65 }, 16: { x: 0.3, y: 0.75 } }, feet)
  return landmarks
}

test('torso framing: non-standing exercises need only head, torso and the working arm', () => {
  const pushUp = { framing: 'torso', limb: ['elbow', 'wrist'] }
  assert.equal(assessFraming(floorPose(), pushUp).status, 'ok') // ข้อเท้าหลุดจอก็นับได้
  assert.equal(assessFraming(floorPose({ near: 0.36, head: 0.36 }), pushUp).status, 'ok')
  assert.equal(assessFraming(floorPose({ near: 0.3 }), pushUp).status, 'noBody')
  assert.equal(assessFraming(floorPose({ head: 0.2 }), pushUp).status, 'tooClose')
  assert.equal(assessFraming(floorPose({ wristX: -0.05 }), pushUp).status, 'tooClose') // แขนที่ออกแรงหลุดจอ
  // ท่ายืนแบบเดิมยังต้องเห็นหัวจรดเท้า
  assert.equal(assessFraming(floorPose()).status, 'noBody')
  // guard ใช้ trackingConfig ของท่าได้โดยตรง
  const guard = createFramingGuard({ ...configOf('Push Up'), frames: 2 })
  guard.update(floorPose())
  assert.equal(guard.update(floorPose()), 'ok')
})

test('every non-standing exercise uses torso framing (no fallback to standing rules)', () => {
  // ท่าพื้น/ท่านอน (horizontal) 6 ท่า ; ท่ายืน (vertical) 9 ท่า ; Pull Up ห้อยตัว = vertical แต่ไม่บังคับเห็นเท้า
  const horizontal = ['Glute Bridge', 'Push Up', 'Bench Press', 'Plank', 'Sit Up', 'Crunch']
  const vertical = ['Squat', 'Lunge', 'Overhead Press', 'Barbell Row', 'Bicep Curl', 'Deadlift', 'Jumping Jacks', 'High Knees', 'Pull Up']
  assert.equal(horizontal.length + vertical.length, EXERCISES.length)
  for (const name of horizontal) {
    assert.equal(configOf(name).orientation, 'horizontal', name)
    assert.equal(configOf(name).framing, 'torso', name)
  }
  for (const name of vertical) assert.notEqual(configOf(name).orientation, 'horizontal', name)
  assert.equal(configOf('Pull Up').framing, 'torso')
  for (const name of vertical.filter((name) => name !== 'Pull Up')) assert.equal(configOf(name).framing, 'full', name)
  assert.equal(configOf('Squat').framing, 'full')
  assert.deepEqual([configOf('Push Up').downAngle, configOf('Push Up').upAngle], [110, 150])
  assert.deepEqual([configOf('Crunch').downAngle, configOf('Crunch').upAngle], [72, 82])
  assert.deepEqual([configOf('Sit Up').downAngle, configOf('Sit Up').upAngle], [35, 75])
})

test('non-standing: push up counts from the camera-side arm at visibility 0.36 with the far arm hidden', () => {
  const tracker = createExerciseTracker(configOf('Push Up'))
  const pose = (angle) => {
    const [shoulder, elbow, wrist] = triple({ x: 0.3, y: 0.6 }, angle, 0.12)
    const landmarks = place(blank(), { 11: shoulder, 13: elbow, 15: wrist, 23: { x: 0.6, y: 0.62 }, 25: { x: 0.75, y: 0.64 } }, 0.36)
    return place(landmarks, { 12: shoulder, 14: elbow, 16: wrist }, 0.1)
  }
  assert.equal(play(tracker, pose, [170, 90, 170, 90, 170]).correctReps, 2)
  assert.equal(createExerciseTracker(configOf('Overhead Press')).update(pose(170)).tracking, false) // ท่ายืนใช้เกณฑ์ 0.5
})

test('hybrid: push up counts from the shoulder dropping toward the wrist when the elbow angle is unreliable', () => {
  const tracker = createExerciseTracker(configOf('Push Up'))
  // กล้องเฉียง: มุมศอกที่เห็นค้าง ~140° ตลอด (ไม่ถึง 110° และไม่ถึง 150°) แต่ไหล่ลดระดับลงหาข้อมือจริง
  const pose = (height) => {
    const wrist = { x: 0.3, y: 0.8 }
    const shoulder = { x: 0.3, y: 0.8 - height }
    const [, , bent] = triple({ x: 0.3, y: 0.8 - height / 2 }, 140, height / 2)
    return place(blank(), { 11: shoulder, 13: { x: 0.3, y: 0.8 - height / 2 }, 15: { ...wrist, x: bent.x }, 23: { x: 0.6, y: 0.8 - 0.4 * height }, 25: { x: 0.8, y: 0.8 } }, 0.8)
  }
  const state = play(tracker, pose, [0.3, 0.12, 0.3, 0.12, 0.3, 0.12, 0.3])
  assert.equal(state.correctReps, 3)
  assert.equal(state.incorrectReps, 0)
  // ลงไม่ถึง 60% ของระยะ = ไม่สุด
  assert.equal(play(createExerciseTracker(configOf('Push Up')), pose, [0.3, 0.21, 0.3]).correctReps, 0)
})

test('plank: timer starts as soon as shoulder, hip and knee line up', () => {
  const tracker = createExerciseTracker(configOf('Plank'))
  const plank = (hipY) => place(blank(), { 11: { x: 0.2, y: 0.6 }, 23: { x: 0.5, y: hipY }, 25: { x: 0.7, y: 0.6 } }, 0.4)
  let at = 0
  tracker.update(plank(0.6), 1, (at += 100))
  const state = tracker.update(plank(0.6), 1, (at += 100))
  assert.equal(state.inForm, true)
  assert.equal(Math.round(state.holdMs), 100)
  assert.equal(tracker.update(plank(0.75), 1, (at += 100)).issue, 'posture')
})

// ท่านอนหงาย (กล้องระดับพื้นด้านข้าง): แนวไหล่-สะโพกเทียบแนวดิ่ง 90° = นอนราบ ; เข่าชันอยู่เหนือสะโพก
function lyingPose(tilt) {
  const hip = { x: 0.55, y: 0.7 }
  const radians = (tilt * Math.PI) / 180
  const shoulder = { x: hip.x - 0.3 * Math.sin(radians), y: hip.y - 0.3 * Math.cos(radians) }
  return place(blank(), { 0: { x: shoulder.x - 0.08, y: shoulder.y - 0.02 }, 11: shoulder, 23: hip, 25: { x: 0.72, y: 0.55 }, 27: { x: 0.8, y: 0.7 } })
}

test('crunch: lifting the shoulder blades counts; lying flat with bent knees is the start position', () => {
  const tracker = createExerciseTracker(configOf('Crunch'))
  assert.equal(play(tracker, lyingPose, [90, 62, 90]).correctReps, 1)
  assert.equal(play(tracker, lyingPose, [90, 62, 90, 62, 90]).correctReps, 3)
  // ขยับหัวเล็กน้อยไม่นับ
  assert.equal(play(tracker, lyingPose, [90, 86, 90]).totalReps, 3)
})

test('sit up: a full sit-up counts, a crunch-height lift is too shallow', () => {
  const tracker = createExerciseTracker(configOf('Sit Up'))
  assert.equal(play(tracker, lyingPose, [90, 20, 90]).correctReps, 1)
  const shallow = play(tracker, lyingPose, [90, 50, 90])
  assert.equal(shallow.correctReps, 1)
  assert.equal(shallow.incorrectReps, 1)
})

test('glute bridge: hips from the floor (~130°) to a straight shoulder-hip-knee line', () => {
  const tracker = createExerciseTracker(configOf('Glute Bridge'))
  assert.equal(play(tracker, hipPose, [130, 172, 130]).correctReps, 1)
  assert.equal(play(tracker, hipPose, [130, 172, 130, 172, 130]).correctReps, 3)
})

test('lunge: split-stance knee from ~160° down to 90° counts', () => {
  const tracker = createExerciseTracker(configOf('Lunge'))
  assert.equal(play(tracker, (knee) => squatPose({ knee }), [162, 90, 162]).correctReps, 1)
})

test('category tabs: Strength 12 (incl. Push Up, Plank, Sit Up, Crunch), Cardio 2, Street Workout 2 (Pull Up, Push Up)', async () => {
  const { searchExercises, inCategory } = await import('./exerciseCatalog.js')
  const names = (category) => searchExercises('', category).map((exercise) => exercise.name).sort()
  assert.deepEqual(names('strength'), [
    'Barbell Row', 'Bench Press', 'Bicep Curl', 'Crunch', 'Deadlift', 'Glute Bridge', 'Lunge', 'Overhead Press', 'Plank', 'Push Up', 'Sit Up', 'Squat',
  ])
  assert.deepEqual(names('cardio'), ['High Knees', 'Jumping Jacks'])
  assert.deepEqual(names('street'), ['Pull Up', 'Push Up'])
  assert.ok(inCategory(findExercise('Push Up'), 'street'))
  assert.equal(findExercise('Chin Up'), null)
  // ค้นหาข้ามหมวด: ท่าในแท็บปัจจุบันขึ้นก่อน
  assert.equal(searchExercises('pu', 'street')[0].name, 'Push Up')
})
