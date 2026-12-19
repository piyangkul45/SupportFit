import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { BODY_PART_KEYS } from '../utils/exerciseAnatomy'
import { MUSCLE_ART_SIZE, muscleArtSrc, muscleArtStyle } from '../utils/muscleArt'

// ปุ่มเลือกส่วนร่างกาย: ภาพหุ่นกล้ามเนื้อ 3D สีเงินชุดเดียวกับ MuscleCategorySelector (public/muscles/<key>.webp)
// value: key ใน BODY_PARTS หรือ null (= ทั้งหมด) ; showAll=false ไม่มีปุ่ม "ทั้งหมด" (ใช้เป็นตัวเลือกใน AI Coach)
export default memo(function BodyPartFilter({ value, onChange, showAll = true, disabled, label, className = '' }) {
  const { t } = useTranslation()
  const options = showAll ? [null, ...BODY_PART_KEYS] : BODY_PART_KEYS
  return (
    <div role="group" aria-label={label || t('anatomy.filterLabel')} className={`flex gap-1.5 overflow-x-auto pb-1 ${className}`}>
      {options.map((key) => {
        const active = value === key
        return (
          <button
            key={key || 'all'}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange(active && key ? null : key)}
            className={`flex w-[4.5rem] shrink-0 flex-col items-center gap-1 rounded-xl border px-1 pb-1.5 pt-2 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
              active
                ? 'border-emerald-400/60 bg-emerald-400/10 text-emerald-100 shadow-[0_0_14px_-4px_rgba(16,185,129,0.6)]'
                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-emerald-400/40 hover:text-slate-200'
            }`}
          >
            <span className="block aspect-[4/3] w-full overflow-hidden rounded-md bg-[#0e1a24]">
              <img
                src={muscleArtSrc(key)}
                alt=""
                width={MUSCLE_ART_SIZE.width}
                height={MUSCLE_ART_SIZE.height}
                loading="lazy"
                draggable={false}
                style={muscleArtStyle(key)}
                className={`h-full w-full select-none ${active ? 'brightness-105 contrast-110' : 'brightness-90'}`}
              />
            </span>
            <span className="whitespace-nowrap">{t(`anatomy.bodyParts.${key || 'all'}`)}</span>
          </button>
        )
      })}
    </div>
  )
})
