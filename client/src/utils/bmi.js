// BMI (Body Mass Index) = น้ำหนัก (กก.) ÷ ส่วนสูง (ม.)² ปัดทศนิยม 1 ตำแหน่ง
// แบ่งหมวดตามเกณฑ์สำหรับคนเอเชีย (WHO Asian cut-offs) — server ใช้เกณฑ์เดียวกันใน server/bmi.js
// ป้ายชื่อหมวด (EN/TH) อยู่ในไฟล์แปลภาษา: bmi.categories.<id>

// [id, ค่าน้อยสุดของหมวด] เรียงจากน้อยไปมาก (หมวดแรกไม่มีขอบล่าง)
export const BMI_CATEGORIES = [
  { id: 'underweight', min: -Infinity },
  { id: 'normal', min: 18.5 },
  { id: 'overweight', min: 23 },
  { id: 'obese1', min: 25 },
  { id: 'obese2', min: 30 },
]

const isPositive = (value) => Number.isFinite(value) && value > 0

// ข้อมูลไม่ครบ/ไม่ใช่ตัวเลขบวก -> null (UI แสดงข้อความชวนไปตั้งค่าโปรไฟล์แทน NaN)
export function calculateBMI(weightKg, heightCm) {
  const weight = Number(weightKg)
  const height = Number(heightCm)
  if (weightKg === '' || heightCm === '' || weightKg == null || heightCm == null) return null
  if (!isPositive(weight) || !isPositive(height)) return null
  const meters = height / 100
  return Math.round((weight / (meters * meters)) * 10) / 10
}

// ใช้ค่าที่ปัดแล้ว จึงไม่มีช่องว่างระหว่างหมวด (เช่น 22.95 -> 23.0 = overweight)
export function bmiCategory(bmi) {
  if (!Number.isFinite(bmi)) return null
  let match = BMI_CATEGORIES[0].id
  for (const { id, min } of BMI_CATEGORIES) if (bmi >= min) match = id
  return match
}

// { bmi, category } หรือ null
export function getBMI(weightKg, heightCm) {
  const bmi = calculateBMI(weightKg, heightCm)
  return bmi === null ? null : { bmi, category: bmiCategory(bmi) }
}

// แถบสเกล 15–35: ความกว้างของแต่ละหมวด (%) และตำแหน่งตัวชี้ (%)
export const BMI_SCALE = { min: 15, max: 35 }

export function bmiScaleSegments() {
  const span = BMI_SCALE.max - BMI_SCALE.min
  return BMI_CATEGORIES.map(({ id, min }, index) => {
    const start = Math.max(min, BMI_SCALE.min)
    const end = BMI_CATEGORIES[index + 1]?.min ?? BMI_SCALE.max
    return { id, start, width: ((end - start) / span) * 100 }
  })
}

export function bmiMarkerPercent(bmi) {
  const ratio = (bmi - BMI_SCALE.min) / (BMI_SCALE.max - BMI_SCALE.min)
  return Math.min(100, Math.max(0, ratio * 100))
}
