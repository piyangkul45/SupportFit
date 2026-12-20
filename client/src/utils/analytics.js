import { localDateString, toDateOnly } from './date.js'

// รายชื่อท่าที่มีการบันทึกไว้ทั้งหมด (ไม่ซ้ำ, เรียงตามตัวอักษร)
export function getExerciseNames(workoutLogs) {
  const names = new Set(workoutLogs.map((log) => log.exercise_name))
  return Array.from(names).sort()
}

// ข้อมูลแนวโน้ม 1RM และ Volume Load ของท่าที่เลือก เรียงจากเก่าไปใหม่
export function getExerciseSeries(workoutLogs, exerciseName) {
  return workoutLogs
    .filter((log) => log.exercise_name === exerciseName)
    .map((log) => ({
      date: toDateOnly(log.created_at),
      estimated_1rm:
        log.estimated_1rm != null ? Number(log.estimated_1rm.toFixed(1)) : null,
      volume_load: log.volume_load,
    }))
    .sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0))
}

// ความถูกต้องของท่า (%) จาก AI Workout Tracker ; log ที่ไม่ได้ใช้กล้อง (ไม่มีผลตรวจฟอร์ม) = null
export function formAccuracy({ correct_reps, incorrect_reps }) {
  const total = (correct_reps || 0) + (incorrect_reps || 0)
  return total ? Math.round(((correct_reps || 0) / total) * 100) : null
}

// ความถูกต้องของท่ารายวัน เรียงจากเก่าไปใหม่ (รวมจำนวนครั้งของวันก่อนคิด % เซตที่เล่นเยอะจึงมีน้ำหนักมากกว่า)
// exerciseName ว่าง = รวมทุกท่า
export function getFormAccuracySeries(workoutLogs, exerciseName = '') {
  const days = new Map()
  for (const log of workoutLogs) {
    if (formAccuracy(log) === null || (exerciseName && log.exercise_name !== exerciseName)) continue
    const date = localDateString(new Date(log.created_at))
    const day = days.get(date) || { date, correct_reps: 0, incorrect_reps: 0 }
    day.correct_reps += log.correct_reps || 0
    day.incorrect_reps += log.incorrect_reps || 0
    days.set(date, day)
  }
  return Array.from(days.values())
    .map((day) => ({ ...day, accuracy: formAccuracy(day) }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

// ผลรวมแคลอรี/โปรตีนรายวัน ย้อนหลังสูงสุด `days` วัน เรียงจากเก่าไปใหม่
export function getDailyMacroSeries(foodLogs, days = 30) {
  const totals = new Map()

  for (const log of foodLogs) {
    const date = toDateOnly(log.created_at)
    if (!date) continue
    const entry = totals.get(date) || { date, calories: 0, protein: 0 }
    entry.calories += log.calories || 0
    entry.protein += log.protein || 0
    totals.set(date, entry)
  }

  return Array.from(totals.values())
    .sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0))
    .slice(-days)
}
