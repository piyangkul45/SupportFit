// BMI (Body Mass Index) = น้ำหนัก (กก.) ÷ ส่วนสูง (ม.)² ปัดทศนิยม 1 ตำแหน่ง
// เกณฑ์สำหรับคนเอเชีย (WHO Asian cut-offs) เหมือน client/src/utils/bmi.js (server เป็น CommonJS จึงแยกไฟล์)

// เรียงจากน้อยไปมาก: หมวดคือหมวดสุดท้ายที่ bmi >= min
const BMI_CATEGORIES = [
  { id: 'underweight', min: -Infinity, en: 'Underweight', th: 'น้ำหนักน้อยกว่าเกณฑ์' },
  { id: 'normal', min: 18.5, en: 'Normal', th: 'สมส่วน (ปกติ)' },
  { id: 'overweight', min: 23, en: 'Overweight', th: 'น้ำหนักเกิน (ท้วม)' },
  { id: 'obese1', min: 25, en: 'Obese Class 1', th: 'อ้วนระดับ 1' },
  { id: 'obese2', min: 30, en: 'Obese Class 2', th: 'อ้วนระดับ 2' },
]

const isPositive = (value) => Number.isFinite(value) && value > 0

// ข้อมูลไม่ครบ/ไม่ใช่ตัวเลขบวก -> null
function calculateBMI(weightKg, heightCm) {
  if (weightKg === '' || heightCm === '' || weightKg == null || heightCm == null) return null
  const weight = Number(weightKg)
  const height = Number(heightCm)
  if (!isPositive(weight) || !isPositive(height)) return null
  const meters = height / 100
  return Math.round((weight / (meters * meters)) * 10) / 10
}

function bmiCategory(bmi) {
  if (!Number.isFinite(bmi)) return null
  let match = BMI_CATEGORIES[0]
  for (const category of BMI_CATEGORIES) if (bmi >= category.min) match = category
  return match
}

// { bmi, category: 'normal', label: { en, th } } หรือ null
function getBMI(weightKg, heightCm) {
  const bmi = calculateBMI(weightKg, heightCm)
  if (bmi === null) return null
  const { id, en, th } = bmiCategory(bmi)
  return { bmi, category: id, label: { en, th } }
}

module.exports = { BMI_CATEGORIES, calculateBMI, bmiCategory, getBMI }
