import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bmiCategory, bmiMarkerPercent, bmiScaleSegments, calculateBMI, getBMI } from './bmi.js'

test('calculates BMI rounded to one decimal', () => {
  assert.equal(calculateBMI(70, 175), 22.9)
  assert.equal(calculateBMI('72', '170'), 24.9)
  assert.equal(calculateBMI(50, 160), 19.5)
})

test('missing or invalid input returns null instead of NaN', () => {
  for (const [w, h] of [[null, 170], [70, null], ['', 170], [70, ''], [0, 170], [70, 0], ['abc', 170], [undefined, undefined], [-5, 170]]) {
    assert.equal(calculateBMI(w, h), null, `${w}/${h}`)
    assert.equal(getBMI(w, h), null)
  }
})

test('Asian cut-offs', () => {
  const cases = [
    [16, 'underweight'], [18.4, 'underweight'], [18.5, 'normal'], [22.9, 'normal'],
    [23, 'overweight'], [24.9, 'overweight'], [25, 'obese1'], [29.9, 'obese1'], [30, 'obese2'], [41, 'obese2'],
  ]
  for (const [bmi, id] of cases) assert.equal(bmiCategory(bmi), id, String(bmi))
  assert.equal(bmiCategory(NaN), null)
  assert.deepEqual(getBMI(90, 170), { bmi: 31.1, category: 'obese2' })
})

test('scale segments fill 100% and marker is clamped', () => {
  const total = bmiScaleSegments().reduce((sum, s) => sum + s.width, 0)
  assert.ok(Math.abs(total - 100) < 1e-9)
  assert.equal(bmiMarkerPercent(10), 0)
  assert.equal(bmiMarkerPercent(50), 100)
  assert.equal(bmiMarkerPercent(25), 50)
})
