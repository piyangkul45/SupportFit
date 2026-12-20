import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Camera, FastForward, Flame, Lightbulb, Play, RotateCcw, Save, Square, TriangleAlert, Volume2, VolumeX, X } from 'lucide-react'
import { calculateCaloriesBurned } from '../utils/calories'
import { CAMERA_EXERCISES, cameraViewOf, findExercise, isCameraTrackable } from '../utils/exerciseCatalog'
import {
  REP_STATUS,
  createExerciseTracker,
  createFramingGuard,
  isHorizontal,
  jointLabelKey,
  statusOfFault,
} from '../utils/exerciseTrackingRules'
import { loadPose } from '../utils/poseLoader'
import { createVoiceCoach } from '../utils/speech'
import Spinner, { ButtonLabel } from './Spinner'

const DEFAULT_EXERCISE = 'Squat'
// เลือกได้เฉพาะ 3 ท่าตัวแทน (Squat / High Knees / Push Up) ตามลำดับใน CAMERA_EXERCISES
const TRACKABLE = CAMERA_EXERCISES.map(({ name }) => findExercise(name))
const SKELETON_COLORS = { ok: '#34d399', warn: '#fbbf24', bad: '#ef4444', framing: '#f59e0b' }
// คู่ landmark ของลำตัว แขน และขา (ไม่วาดใบหน้า)
const BONES = [
  [11, 12], [11, 23], [12, 24], [23, 24],
  [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [27, 29], [29, 31], [27, 31],
  [24, 26], [26, 28], [28, 30], [30, 32], [28, 32],
]
const JOINTS = [...new Set(BONES.flat())]
const MIN_DRAW_VISIBILITY = 0.4
// เฟรมห่างกันเกินนี้ (แท็บค้าง/สลับแอป) ไม่นับเวลาช่วงนั้น
const MAX_FRAME_GAP_MS = 500
const MUTE_KEY = 'supportfit.cameraMuted'

// state ที่ React แสดง: render ใหม่เฉพาะเมื่อค่าเหล่านี้เปลี่ยน (มุม/ความลึกเปลี่ยนทุกเฟรม เขียนลง DOM ตรง)
const EMPTY_VIEW = {
  mode: 'rep',
  totalReps: 0,
  correctReps: 0,
  incorrectReps: 0,
  currentRepStatus: REP_STATUS.PERFECT,
  issue: null,
  tracking: false,
  phase: 'waiting',
  lastRep: null,
  holdSec: 0,
  activeSec: 0,
  inForm: false,
  framing: 'noBody',
}
const VIEW_KEYS = Object.keys(EMPTY_VIEW)

const STATUS_TONES = {
  [REP_STATUS.PERFECT]: 'text-emerald-300',
  [REP_STATUS.TOO_SHALLOW]: 'text-red-400',
  [REP_STATUS.BAD_POSTURE]: 'text-red-400',
}
const severityOf = (issue) => (issue === 'lockout' ? 'warn' : issue ? 'bad' : 'ok')
const FRAME_TONES = {
  ok: 'border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.45)]',
  noBody: 'border-white/40',
  tooClose: 'border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.4)]',
  tooFar: 'border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.4)]',
  offCenter: 'border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.4)]',
}

const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

function readMuted() {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

function writeMuted(value) {
  try {
    window.localStorage.setItem(MUTE_KEY, value ? '1' : '0')
  } catch {
    // private mode: จำค่าไม่ได้ก็ไม่เป็นไร
  }
}

// ท่าเริ่มต้น: ท่าที่ส่งมา (จากหน้ารายละเอียด/ตารางฝึก) ถ้ากล้องรองรับ ไม่งั้น Squat
const resolveExercise = (name) => (isCameraTrackable(findExercise(name)) ? findExercise(name) : findExercise(DEFAULT_EXERCISE))

// คำแนะนำมุมกล้องของท่า (แสดงก่อนเริ่ม: ตอนโหลดกล้อง และตอนยังจัดระยะไม่พอดี)
function CameraAngleGuide({ view, className = '' }) {
  const { t } = useTranslation()
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border border-emerald-400/30 bg-black/70 px-3 py-2.5 text-left ${className}`}>
      <Camera className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">{t(`camera.views.${view}`)}</p>
        <p className="mt-0.5 text-sm text-slate-100">{t(`camera.angleGuide.${view}`)}</p>
      </div>
    </div>
  )
}

function drawSkeleton(context, landmarks, color) {
  const { width, height } = context.canvas
  const visible = (index) => (landmarks[index]?.visibility ?? 0) >= MIN_DRAW_VISIBILITY
  context.lineCap = 'round'
  context.strokeStyle = color
  context.fillStyle = color
  context.lineWidth = Math.max(3, width / 160)
  for (const [from, to] of BONES) {
    if (!visible(from) || !visible(to)) continue
    context.beginPath()
    context.moveTo(landmarks[from].x * width, landmarks[from].y * height)
    context.lineTo(landmarks[to].x * width, landmarks[to].y * height)
    context.stroke()
  }
  for (const index of JOINTS) {
    if (!visible(index)) continue
    context.beginPath()
    context.arc(landmarks[index].x * width, landmarks[index].y * height, Math.max(4, width / 120), 0, Math.PI * 2)
    context.fill()
  }
}

const ERROR_KEYS = {
  NotAllowedError: 'camera.errors.denied',
  NotFoundError: 'camera.errors.noCamera',
  NotReadableError: 'camera.errors.busy',
  InsecureContext: 'camera.errors.insecure',
}

// เหตุผลที่ครั้งนั้นผิด (ไม่ซ้ำ): "ไม่สุดระยะ / ฟอร์มลำตัว"
const reasonsOf = (rep, t) =>
  [...new Set(rep.faults.map(statusOfFault))].map((status) => t(`camera.feedback.reasons.${status}`)).join(t('camera.feedback.separator'))

// ข้อความแนะนำสดของปัญหา: range/lockout ตามกลุ่มท่า, posture ตามชนิดการตรวจลำตัว
function cueText(issue, config, t) {
  if (issue === 'posture') return t(`camera.cues.posture.${config.posture ?? 'upright'}`)
  if (issue === 'position') return t('camera.cues.position')
  return t(`camera.cues.${issue}.${config.group}`)
}

// แถบข้อความด้านล่างกล้อง (เรียงตามความสำคัญ) -> { text, tone } หรือ null
function liveFeedback(view, config, t) {
  if (!view.tracking || view.framing !== 'ok') return null
  if (view.mode === 'hold') {
    if (view.issue) return { text: cueText(view.issue, config, t), tone: 'bad' }
    return view.inForm ? { text: t('camera.hold.inForm'), tone: 'good' } : null
  }
  if (view.issue === 'lockout') return { text: cueText('lockout', config, t), tone: 'warn' }
  if (view.issue) {
    return { text: t('camera.feedback.liveBad', { n: view.totalReps + 1, tip: cueText(view.issue, config, t) }), tone: 'bad' }
  }
  if (view.mode === 'rep' && view.phase === 'up') return { text: t(`camera.cues.deep.${config.group}`), tone: 'good' }
  // ท่าสลับข้าง (High Knees) ต่อเนื่องไม่มีช่วงพัก จึงแสดงผลครั้งล่าสุดตลอด
  if (view.lastRep && (view.mode === 'alternate' || view.phase === 'ready')) {
    const { number } = view.lastRep
    return view.lastRep.correct
      ? { text: t('camera.feedback.repGood', { n: number }), tone: 'good' }
      : { text: t('camera.feedback.repBad', { n: number, reasons: reasonsOf(view.lastRep, t) }), tone: 'bad' }
  }
  return null
}

const FEEDBACK_TONES = {
  good: 'bg-emerald-600/90',
  warn: 'bg-amber-600/90',
  bad: 'bg-red-600/90',
}

const COUNTER_TONES = {
  total: 'border-sky-400/40 bg-slate-950/75 text-sky-200',
  good: 'border-emerald-400/50 bg-emerald-950/75 text-emerald-200',
  bad: 'border-red-400/50 bg-red-950/75 text-red-200',
}

// กล่องตัวเลขบนวิดีโอ: 🔢 รวม / 🟢 ถูก / 🔴 ผิด
function Counter({ tone, label, count, unit }) {
  return (
    <div className={`min-w-0 rounded-xl border px-2.5 py-1.5 backdrop-blur-sm sm:px-3 ${COUNTER_TONES[tone]}`}>
      <p className="truncate text-[11px] font-semibold sm:text-xs">{label}</p>
      <p className="text-xl font-black tabular-nums text-white sm:text-2xl">
        <span key={count} className="inline-block animate-toast-in">
          {count}
        </span>{' '}
        <span className="text-xs font-semibold text-white/70">{unit}</span>
      </p>
    </div>
  )
}

// การ์ดสรุปหลังกดหยุด: จำนวนทั้งหมด อัตราความถูกต้อง ผลแต่ละครั้ง และข้อแนะนำปรับปรุงฟอร์ม (ท่าค้าง = เวลาที่ถูกฟอร์ม)
function SummaryCard({ summary, exercise, calories, canSave, saving, onSave, onResume, onRestart }) {
  const { t } = useTranslation()
  const config = exercise.trackingConfig
  const { totalReps: total, correctReps: correct, incorrectReps: incorrect, accuracy, faultCounts, history } = summary
  const isHold = summary.mode === 'hold'
  const holdTime = formatTime(summary.holdMs / 1000)
  // ข้อผิดพลาดที่พบบ่อย (มากไปน้อย)
  const mistakes = Object.entries(faultCounts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
  const adviceOf = (status) =>
    status === REP_STATUS.BAD_POSTURE
      ? t(`camera.result.advice.posture.${config.posture ?? 'upright'}`)
      : t(`camera.result.advice.range.${config.group}`)
  const tips = []
  if (isHold) tips.push(t(`camera.result.advice.posture.${config.posture ?? 'bodyLine'}`))
  else if (!total) tips.push(t('camera.result.tips.none'))
  else {
    for (const [status, count] of mistakes) tips.push(t(`camera.result.tips.${status}`, { count, advice: adviceOf(status) }))
    if (!mistakes.length) tips.push(t('camera.result.tips.great'))
  }
  const accuracyTone = accuracy >= 80 ? 'text-emerald-300' : accuracy >= 50 ? 'text-amber-300' : 'text-red-300'
  const ringColor = accuracy >= 80 ? '#34d399' : accuracy >= 50 ? '#fbbf24' : '#f87171'

  return (
    <div className="absolute inset-0 z-10 overflow-y-auto bg-obsidian/95 p-4 backdrop-blur-sm sm:p-6">
      <div role="region" aria-labelledby="camera-summary-title" className="mx-auto max-w-lg animate-toast-in">
        <h3 id="camera-summary-title" className="text-lg font-bold text-white">
          {t('camera.result.title')}
        </h3>
        <p className="text-xs text-slate-400">{t('camera.result.subtitle', { exercise: exercise.name })}</p>

        {isHold ? (
          <div className="mt-4 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-5 text-center">
            <p className="text-5xl font-black tabular-nums text-emerald-200">{holdTime}</p>
            <p className="mt-1 text-sm text-slate-300">{t('camera.result.holdLine', { time: holdTime })}</p>
          </div>
        ) : (
          <>
            <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-slate-100">
              {t('camera.result.statsLine', { total, correct, incorrect, accuracy })}
            </p>

            <div className="mt-4 grid grid-cols-[auto_1fr] items-center gap-4">
              {/* วงแหวนอัตราความถูกต้อง */}
              <div
                className="relative grid h-28 w-28 place-items-center rounded-full"
                style={{ background: `conic-gradient(${ringColor} ${accuracy * 3.6}deg, rgba(255,255,255,0.08) 0deg)` }}
                role="img"
                aria-label={`${t('camera.result.accuracy')} ${accuracy}%`}
              >
                <div className="grid h-[5.6rem] w-[5.6rem] place-items-center rounded-full bg-obsidian-raised text-center">
                  <div>
                    <p className={`text-2xl font-black tabular-nums ${accuracyTone}`}>{accuracy}%</p>
                    <p className="text-[10px] uppercase tracking-wider text-slate-500">{t('camera.result.accuracy')}</p>
                  </div>
                </div>
              </div>
              <dl className="grid grid-cols-3 gap-2 text-center">
                <div className="glass-panel px-2 py-2.5">
                  <dt className="text-[11px] text-slate-400">{t('camera.result.total')}</dt>
                  <dd className="text-2xl font-bold tabular-nums text-white">{total}</dd>
                </div>
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] px-2 py-2.5">
                  <dt className="text-[11px] text-emerald-300">🟢 {t('camera.result.correct')}</dt>
                  <dd className="text-2xl font-bold tabular-nums text-emerald-200">{correct}</dd>
                </div>
                <div className="rounded-xl border border-red-400/25 bg-red-500/[0.07] px-2 py-2.5">
                  <dt className="text-[11px] text-red-300">🔴 {t('camera.result.incorrect')}</dt>
                  <dd className="text-2xl font-bold tabular-nums text-red-200">{incorrect}</dd>
                </div>
              </dl>
            </div>
          </>
        )}

        {history.length > 0 && (
          <div className="mt-4">
            <p className="mb-1.5 text-xs font-semibold text-slate-300">{t('camera.result.timeline')}</p>
            <ol className="flex flex-wrap gap-1">
              {history.map((rep) => {
                const label = t('camera.result.repLabel', {
                  n: rep.number,
                  result: t(rep.correct ? 'camera.result.resultCorrect' : 'camera.result.resultIncorrect'),
                })
                return (
                  <li
                    key={rep.number}
                    title={label}
                    className={`grid h-7 w-7 place-items-center rounded-md text-[11px] font-bold tabular-nums ${
                      rep.correct ? 'bg-emerald-500/80 text-white' : 'bg-red-500/80 text-white'
                    }`}
                  >
                    <span className="sr-only">{label}</span>
                    <span aria-hidden>{rep.number}</span>
                  </li>
                )
              })}
            </ol>
          </div>
        )}

        {/* รายงานข้อผิดพลาดที่พบบ่อย */}
        {total > 0 && (
          <div className="mt-4 rounded-xl border border-red-400/20 bg-red-500/[0.06] p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-red-300">
              <TriangleAlert className="h-4 w-4" aria-hidden />
              {t('camera.result.mistakesTitle')}
            </p>
            <p className="mt-1 text-sm text-slate-100">
              {mistakes.length
                ? t('camera.result.mistakesLine', {
                    list: mistakes.map(([status, count]) => t(`camera.result.mistakes.${status}`, { count })).join(', '),
                  })
                : t('camera.result.noMistakes')}
            </p>
          </div>
        )}

        <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            <Lightbulb className="h-4 w-4" aria-hidden />
            {t('camera.result.tipsTitle')}
          </p>
          <ul className="mt-1.5 space-y-1.5 text-sm leading-relaxed text-slate-200">
            {tips.map((tip) => (
              <li key={tip} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" aria-hidden />
                {tip}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-4 space-y-2">
          <button type="button" onClick={onSave} disabled={!canSave || saving} className="btn-accent flex w-full items-center justify-center gap-2">
            <ButtonLabel loading={saving} loadingText={t('workout.saving')}>
              <Save className="h-4 w-4" aria-hidden />
              {isHold ? t('camera.result.saveTime', { time: holdTime }) : t('camera.result.save', { reps: total, count: total })}
              {canSave && (
                <span className="flex items-center gap-1 text-xs font-medium opacity-80">
                  · <Flame className="h-3.5 w-3.5" aria-hidden /> {calories} kcal
                </span>
              )}
            </ButtonLabel>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={onResume} className="btn-ghost flex items-center justify-center gap-1.5 text-sm">
              <Play className="h-4 w-4" aria-hidden />
              {t('camera.result.resume')}
            </button>
            <button type="button" onClick={onRestart} className="btn-ghost flex items-center justify-center gap-1.5 text-sm">
              <RotateCcw className="h-4 w-4" aria-hidden />
              {t('camera.result.restart')}
            </button>
          </div>
          <p className="text-center text-[11px] text-slate-500">{t('camera.result.saveNote')}</p>
        </div>
      </div>
    </div>
  )
}

// กล้อง AI นับครั้ง + ตรวจฟอร์มแบบ real-time เฉพาะ 3 ท่าตัวแทนใน CAMERA_EXERCISES (Squat / High Knees / Push Up)
// กฎอยู่ใน exerciseTrackingRules.js ; ก่อนเริ่มแสดงคำแนะนำมุมกล้องของท่า (CameraAngleGuide)
// - ตรวจระยะกล้องก่อนนับ (กรอบนำสายตาส้ม/เขียว + เสียงแนะนำ) ออกนอกกรอบ = หยุดนับชั่วคราว
// - initialExercise: ชื่อท่าที่ผู้ใช้เลือกมาจากหน้ารายละเอียดท่า / ตารางฝึก (เปลี่ยนท่าได้บนหน้ากล้อง)
// วิดีโอประมวลผลในเครื่องทั้งหมด ไม่มีการอัปโหลด
// onSave(entry) คืน Promise<boolean> เหมือน WorkoutTracker (บันทึกลง workout_logs และอัปเดต Dashboard)
export default function AICameraTracker({ bodyWeightKg, onSave, onClose, initialExercise }) {
  const { t, i18n } = useTranslation()
  const [exercise, setExercise] = useState(() => resolveExercise(initialExercise))
  const config = exercise.trackingConfig
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const angleRef = useRef(null)
  const progressRef = useRef(null)
  const configRef = useRef(config)
  const [initial] = useState(() => ({
    tracker: createExerciseTracker(config),
    framing: createFramingGuard(config),
  }))
  const trackerRef = useRef(initial.tracker)
  const framingRef = useRef(initial.framing)
  const activeRef = useRef({ ms: 0, lastAt: null }) // เวลาที่อยู่ในกรอบพอดี (ใช้เป็นเวลาของคาร์ดิโอ)
  const pausedRef = useRef(false) // เปิดการ์ดสรุปอยู่ = ไม่นับเพิ่ม (กล้องยังเปิดไว้ เล่นต่อได้ทันที)
  // ข้ามการจัดระยะ: ผู้ใช้กดบังคับเริ่มนับทันที (ท่าที่กล้องจัดกรอบยาก) ใช้ต่อจนปิดกล้อง
  const skipFramingRef = useRef(false)
  const [skipFraming, setSkipFraming] = useState(false)
  const [status, setStatus] = useState('loading') // 'loading' | 'running' | 'error'
  const [errorKey, setErrorKey] = useState(null)
  const [view, setView] = useState(EMPTY_VIEW)
  const [summary, setSummary] = useState(null)
  const [saving, setSaving] = useState(false)
  const [muted, setMuted] = useState(readMuted)

  const coach = useMemo(() => createVoiceCoach(), [])
  useEffect(() => {
    coach.setMuted(muted)
    writeMuted(muted)
  }, [coach, muted])
  useEffect(() => () => coach.setMuted(true), [coach]) // ปิดกล้อง = หยุดพูดทันที

  const language = i18n.resolvedLanguage
  const voiceRef = useRef({ t, language })
  useEffect(() => {
    voiceRef.current = { t, language }
  }, [t, language])

  const handleResults = useCallback((results) => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !video.videoWidth) return
    if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth
    if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    context.clearRect(0, 0, canvas.width, canvas.height)

    const landmarks = results.poseLandmarks
    if (pausedRef.current) {
      if (landmarks) drawSkeleton(context, landmarks, SKELETON_COLORS.ok)
      return
    }
    // ระยะกล้องไม่พอดี = หยุดนับชั่วคราว (ส่ง null ให้ตัวนับ: สถานะเดิมค้างไว้ ท่าค้างหยุดเวลา)
    const checked = framingRef.current.update(landmarks)
    const framing = skipFramingRef.current && landmarks ? 'ok' : checked
    const inFrame = framing === 'ok'
    const next = trackerRef.current.update(inFrame ? landmarks : null, video.videoWidth / video.videoHeight)

    const now = performance.now()
    const active = activeRef.current
    if (inFrame && active.lastAt != null) active.ms += Math.min(now - active.lastAt, MAX_FRAME_GAP_MS)
    active.lastAt = inFrame ? now : null

    if (landmarks) drawSkeleton(context, landmarks, inFrame ? SKELETON_COLORS[severityOf(next.issue)] : SKELETON_COLORS.framing)
    // มุม/ความลึกเปลี่ยนทุกเฟรม เขียนลง DOM ตรง ๆ ไม่ให้ React render ใหม่ 30 ครั้งต่อวินาที
    if (angleRef.current) {
      const value = next.tracking && next.angle != null ? next.angle : null
      const isRatio = ['wristSpread', 'kneeLift'].includes(jointLabelKey(configRef.current))
      angleRef.current.textContent = value == null ? '--' : isRatio ? `${value.toFixed(1)}×` : `${Math.round(value)}°`
    }
    if (progressRef.current) {
      const percent = Math.round((next.tracking ? next.progress : 0) * 100)
      progressRef.current.style.height = `${percent}%`
      progressRef.current.dataset.full = percent >= 100 ? 'true' : 'false'
    }

    const shown = { ...next, holdSec: Math.floor(next.holdMs / 1000), activeSec: Math.floor(active.ms / 1000), framing }
    setView((prev) => (VIEW_KEYS.every((key) => prev[key] === shown[key]) ? prev : Object.fromEntries(VIEW_KEYS.map((key) => [key, shown[key]]))))
  }, [])

  // เสียงแนะนำการจัดระยะ: พูดเมื่อสถานะเปลี่ยน และเตือนซ้ำระหว่างที่ยังไม่พอดี (coach มี cooldown กันพูดรัว)
  useEffect(() => {
    if (status !== 'running' || summary) return
    const remind = () => {
      const { t: translate, language: voice } = voiceRef.current
      coach.guide(translate(`camera.voiceFraming.${view.framing}`), voice)
    }
    remind()
    if (view.framing === 'ok') return
    const timer = setInterval(remind, 2000)
    return () => clearInterval(timer)
  }, [coach, status, summary, view.framing])

  // เสียงนับ: ทำถูก = ขานเลข ; ทำผิด = "ครั้งที่ N ฟอร์มยังไม่ถูก" ; ปัญหาใหม่ระหว่างทำ = เตือน ; ท่าค้าง = ขานทุก 10 วินาที
  const spokenRef = useRef({ totalReps: 0, issue: null, holdSec: 0 })
  useEffect(() => {
    const { t: translate, language: voice } = voiceRef.current
    const spoken = spokenRef.current
    if (view.totalReps > spoken.totalReps && view.lastRep) {
      coach.count(view.lastRep.correct ? String(view.lastRep.number) : translate('camera.voice.badRep', { n: view.lastRep.number }), voice)
    } else if (view.holdSec >= spoken.holdSec + 10 && view.holdSec % 10 === 0) {
      coach.count(formatTime(view.holdSec), voice)
    } else if (view.issue && view.issue !== spoken.issue) {
      coach.guide(cueText(view.issue, configRef.current, translate), voice)
    }
    spokenRef.current = {
      totalReps: view.totalReps,
      issue: view.issue,
      holdSec: view.holdSec % 10 === 0 ? view.holdSec : spoken.holdSec,
    }
  }, [coach, view.totalReps, view.issue, view.lastRep, view.holdSec])

  useEffect(() => {
    let stopped = false
    let stream = null
    let frame = null
    let activePose = null

    const fail = (error) => {
      if (stopped) return
      console.error('AI camera failed', error)
      setErrorKey(ERROR_KEYS[error?.name] ?? 'camera.errors.failed')
      setStatus('error')
    }

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('insecure'), { name: 'InsecureContext' })
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        })
        if (stopped) return
        const video = videoRef.current
        video.srcObject = stream
        await video.play()

        activePose = await loadPose()
        if (stopped) return
        activePose.onResults(handleResults)
        setStatus('running')

        // ส่งเฟรมถัดไปเมื่อเฟรมก่อนประมวลผลเสร็จ เครื่องช้าจะข้ามเฟรมแทนการสะสมคิว
        const tick = async () => {
          if (stopped) return
          try {
            if (video.readyState >= 2) await activePose.send({ image: video })
          } catch (error) {
            fail(error)
            return
          }
          if (!stopped) frame = requestAnimationFrame(tick)
        }
        tick()
      } catch (error) {
        fail(error)
      }
    }
    start()

    return () => {
      stopped = true
      if (frame) cancelAnimationFrame(frame)
      activePose?.onResults(() => {})
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [handleResults])

  useEffect(() => {
    const onKeyDown = (event) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  // เริ่มเซตใหม่ (หรือเปลี่ยนท่า): ล้างตัวนับ ตัวตรวจกรอบ และเวลา
  const reset = (nextExercise = exercise) => {
    const nextConfig = nextExercise.trackingConfig
    configRef.current = nextConfig
    trackerRef.current = createExerciseTracker(nextConfig)
    framingRef.current = createFramingGuard(nextConfig)
    activeRef.current = { ms: 0, lastAt: null }
    pausedRef.current = false
    spokenRef.current = { totalReps: 0, issue: null, holdSec: 0 }
    setView(EMPTY_VIEW)
    setSummary(null)
  }

  const changeExercise = (name) => {
    const next = findExercise(name)
    if (!isCameraTrackable(next)) return
    setExercise(next)
    reset(next)
  }

  const stop = () => {
    pausedRef.current = true
    activeRef.current.lastAt = null
    setSummary({ ...trackerRef.current.summary(), activeMs: activeRef.current.ms })
  }

  const resume = () => {
    pausedRef.current = false
    setSummary(null)
  }

  // แคลอรี: ท่าค้าง/คาร์ดิโอ คิดจากเวลาจริง (MET × น้ำหนัก × ชั่วโมง) ; เวท/สตรีท = 1 เซต
  const isHold = config.type === 'hold'
  const timeBased = isHold || exercise.category === 'cardio'
  const durationMin = (source) => (isHold ? source.holdMs : source.activeMs) / 60000
  const caloriesFor = (source) =>
    timeBased
      ? calculateCaloriesBurned({ category: 'cardio', met: exercise.met, durationMin: durationMin(source) }, bodyWeightKg)
      : calculateCaloriesBurned({ category: exercise.category, met: exercise.met, sets: 1 }, bodyWeightKg)
  const liveCalories = caloriesFor({ holdMs: view.holdSec * 1000, activeMs: view.activeSec * 1000 })
  const summaryCalories = summary ? caloriesFor(summary) : 0
  const canSave = summary ? (isHold ? summary.holdMs >= 1000 : summary.totalReps > 0) : false

  const handleSave = async () => {
    if (!canSave || saving) return
    setSaving(true)
    const minutes = Math.max(0.1, Math.round(durationMin(summary) * 10) / 10)
    // ผลตรวจฟอร์ม (กราฟความถูกต้องของท่าในหน้าสถิติ) ; ท่าค้างไม่มีจำนวนครั้ง
    const form = isHold ? {} : { correct_reps: summary.correctReps, incorrect_reps: summary.incorrectReps }
    const entry = timeBased
      ? {
          exercise_name: exercise.name,
          activity_type: exercise.category,
          duration_min: minutes,
          ...(isHold || exercise.category === 'cardio' ? {} : { sets: 1, reps: summary.totalReps }),
          calories_burned: summaryCalories,
          ...form,
        }
      : {
          exercise_name: exercise.name,
          activity_type: exercise.category,
          sets: 1,
          reps: summary.totalReps,
          weight_kg: null,
          calories_burned: summaryCalories,
          ...form,
        }
    try {
      const saved = await onSave(entry)
      if (saved) onClose()
    } finally {
      setSaving(false)
    }
  }

  const inFrame = view.framing === 'ok'
  const feedback = liveFeedback(view, config, t)
  const hint = !inFrame
    ? null
    : !view.tracking
      ? 'camera.hints.noBody'
      : isHold
        ? 'camera.hints.hold'
        : view.phase === 'waiting'
          ? 'camera.hints.standUp'
          : config.type === 'alternate'
            ? 'camera.hints.alternate'
            : 'camera.hints.ready'
  // สีตัวเลขใหญ่ตาม currentRepStatus (ยังไม่เริ่มทำครั้งแรก = ขาว)
  const started = view.totalReps > 0 || view.phase === 'down' || view.phase === 'up'
  const statusTone = started ? STATUS_TONES[view.currentRepStatus] : 'text-white/90'
  const unit = (count) => t('camera.counters.unit', { count })
  const jointKey = jointLabelKey(config)
  // ท่านอนราบ: แนะนำวางกล้องระดับพื้น + กรอบนำสายตาแนวนอนครึ่งล่างของจอ
  const horizontal = isHorizontal(config)
  const cameraView = cameraViewOf(exercise)
  const cameraTip = t(`camera.angleGuide.${cameraView}`)
  const holdTime = formatTime(view.holdSec)

  // portal: การ์ดแม่มี overflow และ animation transform ซึ่งจะครอบ position: fixed ของ modal
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('camera.title', { exercise: exercise.name })}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 sm:p-6"
    >
      <div className="glass-card flex h-full w-full max-w-3xl flex-col overflow-hidden bg-obsidian-raised sm:h-auto sm:max-h-full">
        <header className="flex items-center gap-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="mb-1 truncate text-xs font-semibold tracking-tight text-emerald-300">{t('camera.heading')}</h2>
            <label htmlFor="camera-exercise" className="sr-only">
              {t('camera.exercise')}
            </label>
            {/* เลือกเปลี่ยนท่าบนหน้ากล้อง: เปลี่ยนแล้วเริ่มนับใหม่ */}
            <select
              id="camera-exercise"
              value={exercise.name}
              onChange={(event) => changeExercise(event.target.value)}
              className="w-full max-w-xs truncate rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-sm font-semibold text-white focus:border-emerald-400/60 focus:outline-none"
            >
              {TRACKABLE.map((item) => (
                <option key={item.name} value={item.name} className="bg-obsidian-raised">
                  {item.name} · {t(`camera.views.${cameraViewOf(item)}`)}
                </option>
              ))}
            </select>
            <p className="mt-1 line-clamp-2 text-xs text-slate-400">{cameraTip}</p>
          </div>
          <button
            type="button"
            onClick={() => setMuted((value) => !value)}
            aria-label={t(muted ? 'camera.unmute' : 'camera.mute')}
            aria-pressed={muted}
            title={t(muted ? 'camera.unmute' : 'camera.mute')}
            className="btn-icon"
          >
            {muted ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}
          </button>
          <button type="button" onClick={onClose} aria-label={t('camera.close')} className="btn-icon">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </header>

        <div className="relative min-h-0 flex-1 overflow-hidden bg-black sm:aspect-[4/3] sm:flex-none">
          {/* กล้องหน้าแสดงแบบกระจก: พลิกทั้งวิดีโอและ canvas ส่วนตัวเลข/ข้อความอยู่นอกชั้นที่พลิก */}
          <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full -scale-x-100 object-contain" />
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full -scale-x-100 object-contain" />

          {status === 'running' && !summary && (
            <>
              {/* กรอบนำสายตา: ส้ม = ยังไม่พอดี, เขียว = พร้อม */}
              <div
                aria-hidden
                className={`pointer-events-none absolute rounded-[2rem] border-4 border-dashed transition-colors duration-300 ${
                  horizontal ? 'inset-x-[3%] bottom-[5%] top-[38%]' : 'inset-x-[12%] inset-y-[4%]'
                } ${FRAME_TONES[view.framing]}`}
              />

              {/* ตัวเลขใหญ่: จำนวนครั้ง (สีตามผลครั้งล่าสุด) หรือเวลาที่ค้างท่าถูกฟอร์ม */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span
                  key={isHold ? 'hold' : view.totalReps}
                  aria-hidden
                  className={`font-black tabular-nums [text-shadow:0_2px_16px_rgba(0,0,0,0.8)] ${
                    isHold
                      ? `text-7xl sm:text-8xl ${view.inForm ? 'text-emerald-300' : 'text-white/60'}`
                      : `animate-toast-in text-8xl sm:text-9xl ${statusTone}`
                  } ${inFrame ? '' : 'opacity-40'}`}
                >
                  {isHold ? holdTime : view.totalReps}
                </span>
              </div>

              {/* HUD ด้านบน: [🔢 รวม] [🟢 ถูก] [🔴 ผิด] หรือ [⏱️ เวลาที่ถูกฟอร์ม] */}
              <div className="absolute inset-x-3 top-3 grid grid-cols-3 gap-1.5 sm:right-auto sm:w-[26rem] sm:gap-2" aria-live="polite">
                {isHold ? (
                  <div className="col-span-2">
                    <Counter tone={view.inForm ? 'good' : 'total'} label={t('camera.hold.time')} count={holdTime} unit="" />
                  </div>
                ) : (
                  <>
                    <Counter tone="total" label={t('camera.counters.total')} count={view.totalReps} unit={unit(view.totalReps)} />
                    <Counter tone="good" label={t('camera.counters.correct')} count={view.correctReps} unit={unit(view.correctReps)} />
                    <Counter tone="bad" label={t('camera.counters.incorrect')} count={view.incorrectReps} unit={unit(view.incorrectReps)} />
                  </>
                )}
              </div>

              {/* มุมข้อต่อที่วัด: มือถืออยู่ใต้กล่องตัวเลข จอใหญ่อยู่มุมขวาบน */}
              {jointKey && (
                <span className="absolute left-3 top-[4.6rem] rounded-lg bg-black/60 px-2.5 py-1 text-sm font-semibold tabular-nums text-emerald-300 sm:left-auto sm:right-3 sm:top-3">
                  {t(`camera.joints.${jointKey}`)} <span ref={angleRef}>--</span>
                </span>
              )}

              {/* แถบความลึกของท่าแบบ real-time (เต็ม = ถึงเกณฑ์ downAngle) */}
              {!isHold && (
                <div
                  className="absolute bottom-16 right-3 top-[7.5rem] flex w-3 flex-col justify-end overflow-hidden rounded-full border border-white/20 bg-black/50 sm:top-14"
                  role="img"
                  aria-label={t('camera.progress')}
                >
                  <div
                    ref={progressRef}
                    className="w-full rounded-full bg-sky-400 transition-[height] duration-75 data-[full=true]:bg-emerald-400"
                    style={{ height: '0%' }}
                  />
                </div>
              )}

              {/* ข้อความจัดระยะกล้อง (แบบหน้าสแกนของแอปธนาคาร) ; พอดีแล้ว = ข้อความเขียวแล้วจางหายเอง ให้เห็นวิดีโอเต็มที่ */}
              <div className="pointer-events-none absolute inset-x-3 top-[7.5rem] flex flex-col items-center sm:top-20">
                <p
                  key={view.framing}
                  role="status"
                  className={`rounded-xl px-4 py-2 text-center text-sm font-bold text-white shadow-lg sm:text-base ${
                    inFrame ? 'animate-ready-out bg-emerald-600/90' : 'animate-toast-in bg-amber-500/90'
                  }`}
                >
                  {t(`camera.framing.${view.framing}`)}
                  {!inFrame && <span className="mt-0.5 block text-xs font-semibold opacity-90">{cameraTip}</span>}
                  {!inFrame && started && <span className="ml-1.5 text-xs font-semibold opacity-90">· {t('camera.paused')}</span>}
                </p>
                {!inFrame && !skipFraming && (
                  <button
                    type="button"
                    onClick={() => {
                      skipFramingRef.current = true
                      setSkipFraming(true)
                    }}
                    className="pointer-events-auto mt-2 flex items-center gap-1.5 rounded-xl border border-white/30 bg-black/70 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/85"
                  >
                    <FastForward className="h-3.5 w-3.5" aria-hidden />
                    {t('camera.skipFraming')}
                  </button>
                )}
              </div>

              {/* ข้อความแนะนำฟอร์มสด */}
              <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
                {feedback ? (
                  <p
                    key={feedback.text}
                    role="status"
                    className={`animate-toast-in rounded-xl px-4 py-2 text-center text-base font-bold text-white shadow-lg sm:text-lg ${FEEDBACK_TONES[feedback.tone]}`}
                  >
                    {feedback.text}
                  </p>
                ) : (
                  hint && <p className="rounded-xl bg-black/60 px-3 py-1.5 text-center text-sm text-slate-200">{t(hint)}</p>
                )}
              </div>
            </>
          )}

          {summary && (
            <SummaryCard
              summary={summary}
              exercise={exercise}
              calories={summaryCalories}
              canSave={canSave}
              saving={saving}
              onSave={handleSave}
              onResume={resume}
              onRestart={() => reset()}
            />
          )}

          {status === 'loading' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-slate-300">
              <Spinner className="h-8 w-8" />
              {t('camera.loading')}
              <CameraAngleGuide view={cameraView} className="mx-4 mt-2 max-w-sm" />
            </div>
          )}

          {status === 'error' && (
            <p role="alert" className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-red-300">
              {t(errorKey)}
            </p>
          )}
        </div>

        {!summary && (
          <footer className="space-y-2.5 p-4">
            <div className="flex items-center gap-2">
              <span className="flex flex-1 items-center gap-1.5 text-sm text-slate-300">
                <Flame className="h-4 w-4 text-orange-400" aria-hidden />
                {isHold
                  ? `${holdTime} · ${liveCalories} kcal`
                  : t('camera.summary', { reps: view.totalReps, kcal: view.totalReps ? liveCalories : 0 })}
              </span>
              <button type="button" onClick={() => reset()} disabled={!view.totalReps && !view.holdSec} className="btn-icon">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                {t('camera.reset')}
              </button>
            </div>
            <button
              type="button"
              onClick={stop}
              disabled={status !== 'running'}
              className="btn-accent flex w-full items-center justify-center gap-2"
            >
              <Square className="h-4 w-4 fill-current" aria-hidden />
              {t('camera.stop')}
            </button>
            <p className="text-center text-[11px] text-slate-500">{t('camera.privacy')}</p>
          </footer>
        )}
      </div>
    </div>,
    document.body
  )
}
