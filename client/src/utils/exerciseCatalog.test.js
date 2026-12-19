import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAMERA_EXERCISES, EXERCISES, cameraViewOf, findExercise, isCameraTrackable } from './exerciseCatalog.js'
import { isHorizontal } from './exerciseTrackingRules.js'

test('AI Workout Tracker supports exactly Squat, High Knees and Push Up', () => {
  const trackable = EXERCISES.filter(isCameraTrackable).map((exercise) => exercise.name)
  assert.deepEqual(trackable.sort(), ['High Knees', 'Push Up', 'Squat'])
  assert.equal(EXERCISES.length, 15, 'Exercise Library still lists all 15 exercises')
})

test('each camera exercise has rules and the matching camera view', () => {
  assert.deepEqual(
    CAMERA_EXERCISES.map(({ name }) => [name, cameraViewOf(findExercise(name))]),
    [['Squat', 'side'], ['High Knees', 'front'], ['Push Up', 'floor']]
  )
  for (const { name, view } of CAMERA_EXERCISES) {
    const { trackingConfig } = findExercise(name)
    assert.ok(trackingConfig, name)
    // floor = ท่าพื้น (กรอบแนวนอน) ; side/front = ท่ายืนที่มุมกล้องตรงกับกฎ
    if (view === 'floor') assert.equal(isHorizontal(trackingConfig), true, name)
    else assert.equal(trackingConfig.cameraAngle, view, name)
  }
})

test('other exercises are manual-only', () => {
  for (const name of ['Lunge', 'Plank', 'Bench Press', 'Pull Up']) {
    assert.equal(isCameraTrackable(findExercise(name)), false, name)
    assert.equal(cameraViewOf(findExercise(name)), null, name)
  }
  assert.equal(isCameraTrackable(null), false)
})
