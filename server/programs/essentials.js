// Essential 15: ท่าพื้นฐานหลักที่แอปแสดง (คลังท่า โปรแกรม AI Coach กล้อง) ตรงกับ client/src/utils/exerciseCatalog.js
// ชื่อต้องตรงกับ name ใน parser/exerciseDatabase.json ; ใช้กับผลค้นหาท่า, preset และท่าที่ AI เลือกได้
// (parser เสียง/ข้อความยังรู้จักทุกท่าในฐานข้อมูล เพื่อบันทึกสิ่งที่ผู้ใช้ทำจริงได้)

const ESSENTIAL_EXERCISES = [
  // Strength
  'Squat', 'Lunge', 'Glute Bridge', 'Push Up', 'Bench Press', 'Overhead Press', 'Barbell Row', 'Bicep Curl', 'Deadlift',
  // Core
  'Plank', 'Sit Up', 'Crunch',
  // Cardio & Street Workout
  'Jumping Jacks', 'High Knees', 'Pull Up',
]

const ESSENTIAL_SET = new Set(ESSENTIAL_EXERCISES.map((name) => name.toLowerCase()))
const isEssentialExercise = (name) => ESSENTIAL_SET.has(String(name || '').trim().toLowerCase())

module.exports = { ESSENTIAL_EXERCISES, isEssentialExercise }
