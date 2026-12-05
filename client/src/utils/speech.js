// พูดข้อความตอบกลับผู้ใช้ผ่าน Web Speech API (SpeechSynthesis) ตามภาษาที่เลือกในแอป
const VOICE_LANG = { en: 'en-US', th: 'th-TH' }

const synth = () => (typeof window !== 'undefined' ? window.speechSynthesis : null)

export function speak(text, language = 'th') {
  const speech = synth()
  if (!speech) return

  speech.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = VOICE_LANG[language] ?? VOICE_LANG.th
  utterance.rate = 1
  speech.speak(utterance)
}

// เสียงโค้ชของกล้อง AI
// - guide(text): คำแนะนำ (จัดระยะกล้อง / ฟอร์ม) มี cooldown ไม่ให้พูดรัว ; ข้อความเดิมซ้ำต้องรอ 2 เท่า
// - count(text): ขานจำนวนครั้ง พูดทันทีเสมอ (ทำเร็วกว่า cooldown ได้) และเลื่อนคำแนะนำถัดไปออกไป
// - muted: ปิดเสียงแล้วหยุดพูดทันที
// say(text, language) แยกออกมาเพื่อทดสอบได้โดยไม่ต้องมีเบราว์เซอร์
export const VOICE_COOLDOWN_MS = 3800

export function createVoiceCoach({ cooldownMs = VOICE_COOLDOWN_MS, now = () => Date.now(), say = speak, stop } = {}) {
  let muted = false
  let lastGuideAt = -Infinity
  let lastGuideText = null
  const silence = stop ?? (() => synth()?.cancel())

  return {
    guide(text, language) {
      if (muted || !text) return false
      const at = now()
      const wait = text === lastGuideText ? cooldownMs * 2 : cooldownMs
      if (at - lastGuideAt < wait) return false
      lastGuideAt = at
      lastGuideText = text
      say(text, language)
      return true
    },
    count(text, language) {
      if (muted || !text) return false
      // คำแนะนำที่พูดค้างอยู่ถูกตัด ไม่ให้คำแนะนำถัดไปแทรกการขานเลขทันที
      lastGuideAt = Math.max(lastGuideAt, now() - cooldownMs / 2)
      say(text, language)
      return true
    },
    setMuted(value) {
      muted = Boolean(value)
      if (muted) silence()
    },
    get muted() {
      return muted
    },
  }
}
