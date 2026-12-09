// แหล่งอ้างอิงข้อมูลโภชนาการ + การปรับปริมาณ (จำนวนที่/กรัม) ของผลวิเคราะห์อาหารจาก AI
// item จาก /api/meals/analyze(-image): { name, calories, protein_g, carbs_g, fat_g, portion_g, portion_unit, source, confidence }
// ค่าสารอาหารของ item คือค่าของ 1 ที่ (portion_g กรัม) ; servings = ตัวคูณที่ผู้ใช้เลือก (ค่าเริ่มต้น 1)

// ชื่อ/คำอธิบายอยู่ใน locales (meal.sources.<key>) ที่นี่เก็บแค่ลิงก์
export const NUTRITION_SOURCES = {
  thai: {
    links: [
      { key: 'anamai', url: 'https://nutrition2.anamai.moph.go.th' },
      { key: 'inmucal', url: 'https://inmu.mahidol.ac.th' },
    ],
  },
  usda: {
    links: [{ key: 'usda', url: 'https://fdc.nal.usda.gov' }],
  },
}

// เกณฑ์แนะนำรายวัน (Thai RDI) ใช้กับเป้าหมายรายวัน ไม่ใช่ค่าของเมนู
export const RDI_SOURCE = { key: 'thaiRdi', url: 'https://www.fda.moph.go.th' }

export const SERVING_PRESETS = [0.5, 1, 1.5, 2]
export const MIN_SERVINGS = 0.1
export const MAX_SERVINGS = 10
export const MAX_GRAMS = 5000

const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits

// ปัดเป็นทศนิยม 2 ตำแหน่งและบังคับช่วง 0.1-10 ที่ ; ค่าที่ไม่ใช่ตัวเลข = 1
export function clampServings(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 1
  return round(Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, n)), 2)
}

// กรัมที่ผู้ใช้กรอก -> จำนวนที่ (ต้องรู้ portion_g ของ 1 ที่)
export function servingsFromGrams(grams, portionG) {
  const g = Number(grams)
  if (!portionG || !Number.isFinite(g) || g <= 0) return null
  return clampServings(Math.min(g, MAX_GRAMS) / portionG)
}

// ค่าสารอาหารตามจำนวนที่ที่เลือก (แคลอรีปัดเป็นจำนวนเต็ม สารอาหารทศนิยม 1 ตำแหน่ง)
export function scaleNutrition(item, servings = item.servings ?? 1) {
  const factor = clampServings(servings)
  return {
    calories: Math.round((Number(item.calories) || 0) * factor),
    protein_g: round((Number(item.protein_g) || 0) * factor),
    carbs_g: round((Number(item.carbs_g) || 0) * factor),
    fat_g: round((Number(item.fat_g) || 0) * factor),
    portion_g: item.portion_g ? Math.round(item.portion_g * factor) : null,
  }
}

// รายการที่จะบันทึก: ค่าตามจำนวนที่ ; ชื่อต่อท้าย "×1.5" ถ้าไม่ใช่ 1 ที่ จะได้รู้ภายหลังว่ากินเท่าไร
export function toLogItem(item) {
  const servings = clampServings(item.servings ?? 1)
  const scaled = scaleNutrition(item, servings)
  return {
    name: servings === 1 ? item.name : `${item.name} ×${servings}`.slice(0, 120),
    calories: scaled.calories,
    protein_g: scaled.protein_g,
    carbs_g: scaled.carbs_g,
    fat_g: scaled.fat_g,
  }
}

// แหล่งอ้างอิงที่ใช้ในผลลัพธ์ชุดนี้ (ไม่ซ้ำ เรียงไทยก่อน)
export function sourcesOf(items) {
  return Object.keys(NUTRITION_SOURCES).filter((key) => items.some((item) => item.source === key))
}
