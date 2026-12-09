// AI Meal Logger: ส่งข้อความที่ผู้ใช้พิมพ์/พูดว่ากินอะไรไปให้ Gemini ประเมินสารอาหาร
//
// บังคับให้ตอบเป็น JSON { items: [{ name, calories, protein_g, carbs_g, fat_g, portion_g, portion_unit, source, confidence }] }
// portion_g/portion_unit = ปริมาณที่ใช้คำนวณ (เช่น 350 กรัม / "1 จาน") ให้ผู้ใช้รู้ฐานของตัวเลขและปรับสัดส่วนเองได้
// source = ฐานข้อมูลอ้างอิง ('thai' = กรมอนามัย/INMUCAL ม.มหิดล, 'usda' = USDA FoodData Central)
// ข้อความเดียวอาจมีหลายเมนู ("ข้าวมันไก่กับชาเย็น") จึงคืนเป็น array ข้อความที่ไม่ใช่อาหาร = items ว่าง
// API key อยู่ฝั่ง server เท่านั้น (GEMINI_API_KEY) ไม่ตั้ง = createMealAnalyzer คืน null
// โมเดล/timeout/การลองโมเดลสำรอง: ดู geminiModels.js (ล้มเหลว -> GeminiError ที่มี reason)

const { Type } = require('@google/genai')
const { createGeminiCaller, classifyError, GeminiError } = require('./geminiModels')

const MAX_ITEMS = 10

const SYSTEM_PROMPT = [
  'คุณคือนักโภชนาการ ผู้ใช้จะบอกว่ากินอะไรไป (ภาษาไทยหรืออังกฤษ อาจถอดเสียงเพี้ยน) จงประเมินสารอาหารและตอบเป็น JSON เท่านั้น',
  'แยกเป็นรายการละ 1 เมนู/เครื่องดื่ม ถ้าไม่ระบุปริมาณให้ใช้ 1 ที่/จานมาตรฐานแบบไทย ถ้าระบุจำนวน (เช่น ไข่ 2 ฟอง) ให้รวมเป็นรายการเดียว',
  'name: ชื่อเมนูตามภาษาที่ผู้ใช้พูด รวมปริมาณถ้ามี (เช่น "ข้าวมันไก่", "ไข่ต้ม 2 ฟอง")',
  'calories: กิโลแคลอรี, protein_g / carbs_g / fat_g: กรัม เป็นตัวเลขไม่ติดลบ',
  'portion_g: น้ำหนักโดยประมาณของปริมาณที่ใช้คำนวณ หน่วยกรัม (เครื่องดื่มใช้มิลลิลิตร≈กรัม) เช่น ข้าวผัดกะเพราไก่ไข่ดาว 1 จาน ≈ 350',
  'portion_unit: หน่วยบริโภคของปริมาณนั้น สั้นๆ ตามภาษาของชื่อเมนู เช่น "1 จาน", "1 ชาม", "1 แก้ว", "2 ฟอง"',
  'source: ฐานข้อมูลที่ใช้เทียบค่า เมนูอาหารไทย/อาหารพื้นบ้านไทย = "thai" (ตารางแสดงคุณค่าทางโภชนาการของอาหารไทย สำนักโภชนาการ กรมอนามัย / INMUCAL สถาบันโภชนาการ ม.มหิดล)',
  '  อาหารสากล วัตถุดิบเดี่ยว หรือผลิตภัณฑ์ทั่วไป = "usda" (USDA FoodData Central) ให้ค่าสารอาหารสอดคล้องกับฐานข้อมูลที่ระบุ',
  'confidence: ความมั่นใจของการประเมิน "high" (เมนูชัด ปริมาณมาตรฐาน), "medium" (ปริมาณ/สูตรไม่แน่นอน), "low" (มองไม่ชัด ต้องเดาส่วนประกอบ)',
  'ถ้าข้อความไม่เกี่ยวกับอาหารหรือเครื่องดื่ม ให้ตอบ items เป็น array ว่าง',
].join('\n')

const SOURCES = ['thai', 'usda']
const CONFIDENCE_LEVELS = ['high', 'medium', 'low']
const MAX_PORTION_G = 5000

const ITEM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    calories: { type: Type.NUMBER },
    protein_g: { type: Type.NUMBER },
    carbs_g: { type: Type.NUMBER },
    fat_g: { type: Type.NUMBER },
    portion_g: { type: Type.NUMBER },
    portion_unit: { type: Type.STRING },
    source: { type: Type.STRING, enum: SOURCES },
    confidence: { type: Type.STRING, enum: CONFIDENCE_LEVELS },
  },
  required: ['name', 'calories', 'protein_g', 'carbs_g', 'fat_g', 'portion_g', 'portion_unit', 'source', 'confidence'],
  propertyOrdering: ['name', 'portion_g', 'portion_unit', 'calories', 'protein_g', 'carbs_g', 'fat_g', 'source', 'confidence'],
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: { items: { type: Type.ARRAY, items: ITEM_SCHEMA } },
  required: ['items'],
}

const toAmount = (value, digits = 1) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value * 10 ** digits) / 10 ** digits : 0

const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback)
// โมเดลไม่ระบุแหล่งอ้างอิง: ชื่อเมนูที่มีอักษรไทยถือเป็นอาหารไทย
const defaultSource = (name) => (/[฀-๿]/.test(name) ? 'thai' : 'usda')

// ตรวจและปัดค่าที่โมเดลตอบ ตัดรายการที่ไม่มีชื่อทิ้ง
// portion_g ที่ไม่สมเหตุสมผล (<=0 หรือเกิน 5 กก.) = null (UI ปรับได้แค่จำนวนที่ ไม่ใช่กรัม)
function normalizeItems(data) {
  if (!Array.isArray(data?.items)) return []
  return data.items
    .map((item) => {
      const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 120) : ''
      const portion = toAmount(item?.portion_g, 0)
      return {
        name,
        calories: toAmount(item?.calories, 0),
        protein_g: toAmount(item?.protein_g),
        carbs_g: toAmount(item?.carbs_g),
        fat_g: toAmount(item?.fat_g),
        portion_g: portion > 0 && portion <= MAX_PORTION_G ? portion : null,
        portion_unit: typeof item?.portion_unit === 'string' ? item.portion_unit.trim().slice(0, 40) : '',
        source: oneOf(item?.source, SOURCES, defaultSource(name)),
        confidence: oneOf(item?.confidence, CONFIDENCE_LEVELS, 'medium'),
      }
    })
    .filter((item) => item.name)
    .slice(0, MAX_ITEMS)
}

// คืน async (text) => [{ name, calories, protein_g, carbs_g, fat_g }] ([] = ไม่ใช่อาหาร)
// ล้มเหลวทุกโมเดล -> throw GeminiError (ดู reason) ให้ route เลือกข้อความแจ้งผู้ใช้
// options อื่น (model, fallbackModel, generate, logger) ส่งต่อให้ createGeminiCaller
function createMealAnalyzer({ apiKey = process.env.GEMINI_API_KEY, ...options } = {}) {
  if (!apiKey) return null
  const callGemini = createGeminiCaller({ apiKey, label: 'meal', ...options })

  return function analyzeMeal(text) {
    return callGemini(
      {
        contents: text,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0,
        },
      },
      (response) => normalizeItems(JSON.parse(response.text || 'null'))
    )
  }
}

// ---- วิเคราะห์จากรูปอาหาร (Gemini Vision) ----
// รุ่น flash-lite รับภาพได้ ใช้เวลาราว 4-8 วินาที จึงให้เวลาต่อโมเดลนานกว่าข้อความ
const IMAGE_TIMEOUT_MS = 25000
const IMAGE_PROMPT = [
  'นี่คือรูปอาหาร/เครื่องดื่มที่ผู้ใช้กินหรือกำลังจะกิน จงระบุแต่ละเมนูที่เห็นในรูปและประเมินสารอาหารตามปริมาณที่เห็นจริง',
  'ประเมินขนาดจานจากภาชนะ/ช้อนส้อมในรูป (เทียบภาชนะมาตรฐาน) แล้วใส่น้ำหนักที่ประเมินใน portion_g ถ้าเห็นหลายจานให้แยกรายการ ถ้ารูปไม่ใช่อาหารให้ตอบ items เป็น array ว่าง',
  'ถ้ามองไม่เห็นปริมาณน้ำมัน/น้ำจิ้ม/เครื่องปรุงชัดเจน ให้ใช้สูตรมาตรฐานและลด confidence ลง',
].join('\n')

// คืน async ({ data, mimeType, note, language }) => [{ name, calories, protein_g, carbs_g, fat_g }] ([] = ไม่พบอาหารในรูป)
// data = base64 ของรูป (ไม่มี prefix data:) ; note = ข้อความเสริมจากผู้ใช้ (เช่น "ไม่กินหนังไก่") ไม่บังคับ
// language: ภาษาของชื่อเมนู ('th' | 'en') เพราะรูปไม่มีภาษาให้ตามเหมือนข้อความ
function createMealImageAnalyzer({ apiKey = process.env.GEMINI_API_KEY, ...options } = {}) {
  if (!apiKey) return null
  const callGemini = createGeminiCaller({ apiKey, label: 'meal-image', timeoutMs: IMAGE_TIMEOUT_MS, ...options })

  return function analyzeMealImage({ data, mimeType, note = '', language = 'th' }) {
    const parts = [
      { inlineData: { mimeType, data } },
      {
        text: [
          IMAGE_PROMPT,
          `ตั้งชื่อเมนูเป็นภาษา${language === 'en' ? 'อังกฤษ' : 'ไทย'}`,
          note ? `ข้อมูลเพิ่มเติมจากผู้ใช้: ${note}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ]
    return callGemini(
      {
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0,
        },
      },
      (response) => normalizeItems(JSON.parse(response.text || 'null'))
    )
  }
}

module.exports = { SOURCES, CONFIDENCE_LEVELS, createMealAnalyzer, createMealImageAnalyzer, normalizeItems, classifyError, GeminiError, SYSTEM_PROMPT }
