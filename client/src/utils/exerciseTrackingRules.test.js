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

test('all 53 exercises have a valid trackingConfig', () => {
  assert.equal(EXERCISES.length, 53)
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
  assert.equal(configOf('Mountain Climber').type, 'alternate')
  assert.equal(configOf('Push Up').group, 'push')
  assert.equal(configOf('Overhead Press').cameraAngle, 'front')
})

test('squat: a deep, upright rep counts as correct only after standing back up', () => {
  const tracker = createExerciseTracker(configOf('Bodyweight Squat'))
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
  const tracker = createExerciseTracker(configOf('Bodyweight Squat'))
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
  const tracker = createExerciseTracker(configOf('Bodyweight Squat'))
  assert.equal(play(tracker, (knee) => squatPose({ knee }), [175, 155, 175, 150, 175]).totalReps, 0)
})

test('squat: leaning the torso too far is a posture fault', () => {
  const tracker = createExerciseTracker(configOf('Bodyweight Squat'))
  const state = play(tracker, (knee) => squatPose({ knee, lean: 70 }), [175, 85, 175])
  assert.equal(state.totalReps, 1)
  assert.equal(state.incorrectReps, 1)
  assert.ok(state.lastRep.faults.includes('posture'))
  assert.equal(tracker.summary().faultCounts[REP_STATUS.BAD_POSTURE], 1)
})

test('push up: elbow below 90° then above 160° counts one rep', () => {
  const tracker = createExerciseTracker(configOf('Bench Press'))
  const state = play(tracker, elbowPose, [170, 80, 170, 80, 170])
  assert.equal(state.correctReps, 2)
  const partial = play(createExerciseTracker(configOf('Bench Press')), elbowPose, [170, 110, 170])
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

test('alternate: mountain climber counts left/right knee drives, not the same side twice', () => {
  const tracker = createExerciseTracker(configOf('Mountain Climber'))
  const legs = (left, right) => {
    const [ls, lh, lk] = triple({ x: 0.5, y: 0.5 }, left, 0.25)
    const [rs, rh, rk] = triple({ x: 0.5, y: 0.5 }, right, 0.25)
    return place(blank(), { 11: ls, 23: lh, 25: lk, 12: rs, 24: rh, 26: rk })
  }
  const drive = (side) => {
    for (let frame = 0; frame < 8; frame++) tracker.update(legs(170, 170))
    let state
    for (let frame = 0; frame < 8; frame++) state = tracker.update(side === 'left' ? legs(90, 170) : legs(170, 90))
    return state
  }
  drive('left')
  drive('right')
  assert.equal(drive('left').totalReps, 3)
  assert.equal(drive('left').totalReps, 3) // ซ้ายซ้ำไม่นับ
  assert.equal(drive('right').totalReps, 4)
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
