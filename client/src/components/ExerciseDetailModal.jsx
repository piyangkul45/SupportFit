import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { Camera, Check, Dumbbell, Footprints, PenLine, Pause, Play, TriangleAlert, Wind, X } from 'lucide-react'
import { getAnatomy } from '../utils/exerciseAnatomy'
import { isCameraTrackable } from '../utils/exerciseCatalog'
import { GUIDE_KEYS, MEDIA_VIEWS, getExerciseMedia, getGuidePattern } from '../utils/exerciseMedia'
import ExerciseBadges from './ExerciseBadges'
import { prefersReducedMotion } from '../utils/motion'
import ExerciseVideo from './ExerciseVideo'

const TIP_STYLES = {
  stance: { Icon: Footprints, tone: 'border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-300' },
  breathing: { Icon: Wind, tone: 'border-sky-400/20 bg-sky-400/[0.06] text-sky-300' },
  caution: { Icon: TriangleAlert, tone: 'border-amber-400/25 bg-amber-400/[0.07] text-amber-300' },
}

function MuscleChips({ muscles, tone }) {
  const { t } = useTranslation()
  const styles =
    tone === 'primary' ? 'border-red-400/30 bg-red-500/10 text-red-100' : 'border-red-300/15 bg-red-300/[0.05] text-red-100/75'
  return muscles.map((muscle) => (
    <li key={muscle} className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${styles}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone === 'primary' ? 'bg-red-500' : 'bg-red-300/50'}`} aria-hidden />
      {t(`anatomy.muscles.${muscle}`)}
    </li>
  ))
}

// ปุ่มสลับแบบกลุ่ม (radiogroup) บนวิดีโอ
function Segmented({ label, value, options, onChange }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-black/70 p-0.5 ring-1 ring-white/15 backdrop-blur-sm">
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
              active ? 'bg-orange-500 text-white shadow-[0_0_10px_-2px_rgba(249,115,22,0.9)]' : 'text-slate-300 hover:text-white'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

// ป๊อปอัปรายละเอียดท่า: วิดีโอ Anatomy ขนาดใหญ่ (เล่นทันทีเมื่อเปิด หยุดเมื่อปิด) + รูป Anatomy ที่กล้ามเนื้อเป้าหมายเต้นเป็นสีแดง
// + คำแนะนำมือใหม่ 3 ข้อ (การวางเท้า / การหายใจ / ข้อควรระวัง) ; onSelect(exercise) = เลือกท่านี้ไปกรอกเซต/ครั้ง
// onOpenCamera(exercise): เปิดกล้อง AI นับครั้งด้วยท่านี้ทันที (ไม่ส่ง = ไม่แสดงปุ่ม)
export default function ExerciseDetailModal({ exercise, categoryLabel, onSelect, onOpenCamera, onClose }) {
  const { t } = useTranslation()
  const anatomy = getAnatomy(exercise.name)
  const [unavailable, setUnavailable] = useState(false) // โหลดสื่อไม่ได้ทุกแบบ -> แสดง Anatomy แทน
  const found = getExerciseMedia(exercise.name)
  const media = unavailable ? null : found
  const pattern = getGuidePattern(exercise.name)
  const [autoPlay] = useState(() => !prefersReducedMotion())
  const [playing, setPlaying] = useState(false) // สถานะจริงจาก event play/pause ของวิดีโอ
  const [view, setView] = useState('oblique') // มุมเฉียง 3/4 | ด้านข้าง
  const [speed, setSpeed] = useState(1) // 0.5x = ดูจังหวะท่าช้า ๆ
  const videoRef = useRef(null)
  const closeRef = useRef(null)
  const clip = media && (media.views?.[view] || media)

  // ความเร็ว: ตั้งทั้ง defaultPlaybackRate (คงค่าหลัง <video> โหลดแหล่งใหม่ตอนสลับมุม) และ playbackRate
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.defaultPlaybackRate = speed
    video.playbackRate = speed
  }, [speed, view])

  // ปิด Modal = หยุดวิดีโอทันที (ไม่รอให้อนิเมชันปิดจบ)
  const close = useCallback(() => {
    videoRef.current?.pause()
    onClose()
  }, [onClose])

  useEffect(() => {
    closeRef.current?.focus()
    const onKeyDown = (event) => event.key === 'Escape' && close()
    window.addEventListener('keydown', onKeyDown)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = overflow
    }
  }, [close])

  // เปิด Modal = เริ่มเล่นทันที (สำรอง autoPlay ที่บางเบราว์เซอร์ข้าม) ; unmount = หยุดและคืนทรัพยากร
  useEffect(() => {
    const video = videoRef.current
    if (video && autoPlay) video.play().catch(() => {})
    return () => video?.pause()
  }, [autoPlay])

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) video.play().catch(() => {})
    else video.pause()
  }

  // portal ไปที่ body: การ์ดแม่มี transform/overflow-hidden ซึ่งทำให้ position: fixed ไม่เต็มจอ
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="exercise-detail-title"
        className="glass-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-b-none bg-obsidian-raised/95 sm:rounded-b-2xl"
      >
        {/* หัว */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-5 pb-3 pt-4">
          <div className="min-w-0">
            <h3 id="exercise-detail-title" className="truncate text-lg font-bold tracking-tight text-white">
              {exercise.name}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400">{categoryLabel}</span>
              <ExerciseBadges anatomy={anatomy} />
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label={t('exerciseLibrary.close')}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-200"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="overflow-y-auto px-5 pb-5 pt-4">
          {/* แอนิเมชันหุ่นจำลอง 3D ขนาดใหญ่ (พื้น #0e1a24 เท่าพื้นวิดีโอ ขอบกลืนกันด้วย mask) */}
          <div className="relative aspect-[4/5] overflow-hidden rounded-xl border border-white/[0.07] bg-[#0e1a24] sm:aspect-[5/4]">
            {media ? (
              <>
                {/* key = มุมมอง: สลับมุมแล้วโหลดคลิปใหม่ทั้งชุด (sources + poster) */}
                <ExerciseVideo
                  key={view}
                  ref={videoRef}
                  media={clip}
                  autoPlay={autoPlay}
                  label={t('exerciseLibrary.demoAlt', { name: exercise.name })}
                  onPlayingChange={setPlaying}
                  onUnavailable={() => setUnavailable(true)}
                  className="absolute inset-0 h-full w-full object-contain"
                />
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={t(playing ? 'exerciseLibrary.pause' : 'exerciseLibrary.play')}
                  className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm hover:bg-black/85"
                >
                  {playing ? <Pause className="h-3 w-3 fill-current" aria-hidden /> : <Play className="h-3 w-3 fill-current" aria-hidden />}
                  {t(playing ? 'exerciseLibrary.pauseShort' : 'exerciseLibrary.playShort')}
                </button>

                {/* ป้ายกล้ามเนื้อหลักที่ทำงาน (สีเดียวกับมัดที่ไฮไลต์บนตัวละคร) */}
                {anatomy?.primary.length > 0 && (
                  <div className="pointer-events-none absolute left-2 top-2 max-w-[70%] rounded-lg bg-black/60 px-2 py-1 ring-1 ring-orange-500/30 backdrop-blur-sm">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-orange-300/90">{t('exerciseLibrary.primaryWorking')}</p>
                    <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-semibold text-white">
                      {anatomy.primary.map((muscle) => (
                        <span key={muscle} className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#f97316] shadow-[0_0_6px_#f97316]" aria-hidden />
                          {t(`anatomy.muscles.${muscle}`)}
                        </span>
                      ))}
                    </p>
                  </div>
                )}

                {/* มุมมอง (เฉียง / ข้าง) + ความเร็ว (0.5x / 1x) */}
                <div className="absolute bottom-2 right-2 flex flex-col items-end gap-1.5">
                  <Segmented
                    label={t('exerciseLibrary.views.label')}
                    value={view}
                    onChange={setView}
                    options={MEDIA_VIEWS.map((key) => ({ value: key, label: t(`exerciseLibrary.views.${key}`) }))}
                  />
                  <Segmented
                    label={t('exerciseLibrary.speed')}
                    value={speed}
                    onChange={setSpeed}
                    options={[0.5, 1].map((rate) => ({ value: rate, label: `${rate}x` }))}
                  />
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-500">
                <Dumbbell className="h-10 w-10" aria-hidden />
                <p className="px-4 text-center text-[11px]">{t('exerciseLibrary.noDemo')}</p>
              </div>
            )}
          </div>

          {/* กล้ามเนื้อเป้าหมาย */}
          {anatomy && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-red-300">{t('exerciseLibrary.target')}</span>
              <ul className="flex flex-wrap gap-1.5">
                <MuscleChips muscles={anatomy.primary} tone="primary" />
              </ul>
              {anatomy.secondary.length > 0 && (
                <>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-red-200/60">{t('exerciseLibrary.secondary')}</span>
                  <ul className="flex flex-wrap gap-1.5">
                    <MuscleChips muscles={anatomy.secondary} tone="secondary" />
                  </ul>
                </>
              )}
            </div>
          )}

          {/* คำแนะนำมือใหม่ 3 ข้อ */}
          <h4 className="mb-2 mt-5 text-sm font-semibold text-white">{t('exerciseLibrary.beginnerTips')}</h4>
          <ol className="grid gap-2 sm:grid-cols-3">
            {GUIDE_KEYS.map((key, index) => {
              const { Icon, tone } = TIP_STYLES[key]
              return (
                <motion.li
                  key={key}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 + index * 0.07 }}
                  className={`rounded-xl border p-3 ${tone}`}
                >
                  <p className="flex items-center gap-1.5 text-xs font-semibold">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    {t(`exerciseLibrary.tipLabels.${key}`)}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{t(`exerciseLibrary.tips.${pattern}.${key}`)}</p>
                </motion.li>
              )
            })}
          </ol>

          {media && <p className="mt-3 text-[10px] text-slate-600">{t('exerciseLibrary.credit')}</p>}

          {onOpenCamera && isCameraTrackable(exercise) && (
            <button
              type="button"
              onClick={() => {
                videoRef.current?.pause()
                onOpenCamera(exercise)
              }}
              className="btn-ghost mt-4 flex w-full items-center justify-center gap-1.5 border-emerald-400/30 text-emerald-200"
            >
              <Camera className="h-4 w-4" aria-hidden />
              {t('exerciseLibrary.trackWithCamera')}
            </button>
          )}
          {/* กล้อง AI รองรับเฉพาะ 3 ท่าตัวแทน ท่าอื่นบันทึกแบบกรอกเอง */}
          {onOpenCamera && !isCameraTrackable(exercise) && (
            <p className="mt-4 flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-center text-xs text-slate-400">
              <PenLine className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {t('exerciseLibrary.manualOnly')}
            </p>
          )}

          <div className="mt-4 flex gap-2">
            <button type="button" onClick={close} className="btn-ghost flex-1">
              {t('exerciseLibrary.close')}
            </button>
            <button
              type="button"
              onClick={() => {
                videoRef.current?.pause()
                onSelect(exercise)
              }}
              className="btn-accent flex flex-[2] items-center justify-center gap-1.5"
            >
              <Check className="h-4 w-4" aria-hidden />
              {t('exerciseLibrary.select')}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  )
}
