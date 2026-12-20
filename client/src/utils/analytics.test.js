// รันด้วย: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formAccuracy, getExerciseNames, getFormAccuracySeries } from './analytics.js'

const log = (exercise_name, day, correct_reps, incorrect_reps) => ({
  exercise_name, correct_reps, incorrect_reps, created_at: new Date(2026, 11, day, 12).toISOString(),
})

test('formAccuracy: percentage of correct reps, null for logs without a camera result', () => {
  assert.equal(formAccuracy({ correct_reps: 8, incorrect_reps: 2 }), 80)
  assert.equal(formAccuracy({ correct_reps: 0, incorrect_reps: 3 }), 0)
  assert.equal(formAccuracy({ correct_reps: null, incorrect_reps: null }), null)
  assert.equal(formAccuracy({}), null)
})

test('getFormAccuracySeries: weights by reps per day, oldest first, and filters by exercise', () => {
  const logs = [log('Squat', 20, 10, 0), log('Push Up', 19, 1, 1), log('Squat', 19, 18, 0), log('Deadlift', 19)]
  assert.deepEqual(getFormAccuracySeries(logs).map((day) => [day.date, day.accuracy]), [['2026-12-19', 95], ['2026-12-20', 100]])
  assert.deepEqual(getFormAccuracySeries(logs, 'Push Up').map((day) => day.accuracy), [50])
  assert.deepEqual(getFormAccuracySeries(logs, 'Deadlift'), [])
  assert.deepEqual(getExerciseNames(logs), ['Deadlift', 'Push Up', 'Squat'])
})
