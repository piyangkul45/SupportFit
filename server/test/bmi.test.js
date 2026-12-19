const { test } = require('node:test')
const assert = require('node:assert/strict')
const { calculateBMI, getBMI } = require('../bmi')

test('BMI rounded to one decimal, null when data is missing', () => {
  assert.equal(calculateBMI(70, 175), 22.9)
  assert.equal(calculateBMI('72', '170'), 24.9)
  for (const [w, h] of [[null, 170], [70, null], ['', 170], [0, 170], [70, 0], ['x', 170]]) assert.equal(calculateBMI(w, h), null)
})

test('Asian cut-offs with EN/TH labels', () => {
  const cases = [
    [45, 170, 'underweight'], [55, 170, 'normal'], [68, 170, 'overweight'], [75, 170, 'obese1'], [90, 170, 'obese2'],
  ]
  for (const [w, h, id] of cases) assert.equal(getBMI(w, h).category, id, `${w}/${h}`)
  assert.deepEqual(getBMI(90, 170), { bmi: 31.1, category: 'obese2', label: { en: 'Obese Class 2', th: 'อ้วนระดับ 2' } })
})
