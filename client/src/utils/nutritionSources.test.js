import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampServings, scaleNutrition, servingsFromGrams, sourcesOf, toLogItem } from './nutritionSources.js'

const krapao = {
  name: 'ข้าวผัดกะเพราไก่ไข่ดาว',
  calories: 630,
  protein_g: 28,
  carbs_g: 75,
  fat_g: 24,
  portion_g: 350,
  portion_unit: '1 จาน',
  source: 'thai',
  confidence: 'medium',
}

test('scales calories and macros by servings', () => {
  assert.deepEqual(scaleNutrition(krapao, 0.5), { calories: 315, protein_g: 14, carbs_g: 37.5, fat_g: 12, portion_g: 175 })
  assert.deepEqual(scaleNutrition(krapao, 1.5), { calories: 945, protein_g: 42, carbs_g: 112.5, fat_g: 36, portion_g: 525 })
  assert.equal(scaleNutrition({ ...krapao, servings: 2 }).calories, 1260)
})

test('keeps portion_g null when the AI gave no weight', () => {
  assert.equal(scaleNutrition({ ...krapao, portion_g: null }, 2).portion_g, null)
})

test('clamps servings to a sane range', () => {
  assert.equal(clampServings('abc'), 1)
  assert.equal(clampServings(0), 1)
  assert.equal(clampServings(0.01), 0.1)
  assert.equal(clampServings(50), 10)
  assert.equal(clampServings(1.234), 1.23)
})

test('converts grams to servings', () => {
  assert.equal(servingsFromGrams(525, 350), 1.5)
  assert.equal(servingsFromGrams('', 350), null)
  assert.equal(servingsFromGrams(200, null), null)
})

test('log items carry scaled values and mark the serving count', () => {
  assert.deepEqual(toLogItem({ ...krapao, servings: 1 }), {
    name: krapao.name,
    calories: 630,
    protein_g: 28,
    carbs_g: 75,
    fat_g: 24,
  })
  const half = toLogItem({ ...krapao, servings: 0.5 })
  assert.equal(half.name, `${krapao.name} ×0.5`)
  assert.equal(half.calories, 315)
})

test('lists the sources used, Thai first, without duplicates', () => {
  assert.deepEqual(sourcesOf([{ source: 'usda' }, krapao, krapao]), ['thai', 'usda'])
  assert.deepEqual(sourcesOf([{ source: 'other' }]), [])
})
