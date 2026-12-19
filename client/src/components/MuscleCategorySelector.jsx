import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { exercisesForBodyPart } from '../utils/exerciseAnatomy'
import { EXERCISES } from '../utils/exerciseCatalog'
import { MUSCLE_ART_KEYS, MUSCLE_ART_SIZE, muscleArtSrc, muscleArtStyle } from '../utils/muscleArt'

// การ์ดภาพเรนเดอร์ร่างนักกีฬา 3D (โมเดลของแอปเอง: public/muscles/<key>.webp สร้างด้วย scripts/build-muscle-icons.mjs)
// ร่างกล้ามเนื้อสีเทาเงิน มัดเป้าหมายส้มอิฐ ; ภาพพื้นโปร่งใส 720×540 (4:3) ครอปชิดตัว
// การจัดภาพ (fit / position / zoom / จางขอบ) ของแต่ละหมวดอยู่ใน utils/muscleArt.js
// "ทั้งหมด" = ร่างเต็มตัวด้านหน้า + หลังคู่กัน
// มือถือ 3 คอลัมน์: "ทั้งหมด" กว้าง 2 ช่อง (สูงเท่าการ์ดอื่นในแถว) ให้ 8 การ์ดเต็ม 3 แถวพอดี

// พื้นการ์ดสีเรียบ #0e1a24 ผืนเดียวกับพื้นวิดีโอหุ่น 3D ไม่มีวงแสงประกอบ
const CARD_BG = 'bg-[#0e1a24]'

// Muscle Picker แบบการ์ดรูปภาพ อยู่บนสุดของ Exercise Library
// การ์ดที่เลือก = ขอบเขียว Emerald เรืองแสง ; hover = ภาพซูม 1.05 + ขอบเขียวจาง ; ชื่อหมวดตัวหนาสีขาวบนเงาไล่จากขอบล่าง
// value: key ใน BODY_PARTS หรือ null (= ทั้งหมด) ; onChange(key) เรียกทันทีเมื่อกด -> รายการท่ากรองทันที
export default memo(function MuscleCategorySelector({ value, onChange, className = '' }) {
  const { t } = useTranslation()
  const counts = useMemo(
    () => Object.fromEntries(MUSCLE_ART_KEYS.map((key) => [key, key === 'all' ? EXERCISES.length : exercisesForBodyPart(key).length])),
    []
  )

  return (
    <div role="radiogroup" aria-label={t('anatomy.filterLabel')} className={`grid grid-cols-3 gap-2 sm:grid-cols-4 ${className}`}>
      {MUSCLE_ART_KEYS.map((key) => {
        const active = (value || 'all') === key
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(key === 'all' ? null : key)}
            className={`group relative overflow-hidden rounded-2xl border-2 ${key === 'all' ? 'col-span-2 min-h-full sm:col-span-1 sm:aspect-[4/3]' : 'aspect-[4/3]'} text-left outline-none transition-[border-color,box-shadow] duration-300 focus-visible:ring-2 focus-visible:ring-emerald-300/70 ${CARD_BG} ${
              active
                ? 'border-emerald-400 shadow-[0_0_20px_-2px_rgba(16,185,129,0.6)]'
                : 'border-white/10 hover:border-emerald-400/50 hover:shadow-[0_0_16px_-4px_rgba(16,185,129,0.45)] active:border-emerald-400/60'
            }`}
          >
            {/* ภาพซูม 1.05 เมื่อชี้/แตะ (zoom ประจำหมวดอยู่ที่ <img> จึงไม่ทับกัน) */}
            <span className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-105 group-active:scale-105">
              <img
                src={muscleArtSrc(key)}
                alt=""
                width={MUSCLE_ART_SIZE.width}
                height={MUSCLE_ART_SIZE.height}
                loading="lazy"
                decoding="async"
                draggable={false}
                style={muscleArtStyle(key)}
                className={`h-full w-full select-none transition-[filter] duration-300 ${
                  active
                    ? 'brightness-105 contrast-110 saturate-110'
                    : 'brightness-[0.88] contrast-[1.06] group-hover:brightness-100'
                }`}
              />
            </span>

            {/* เงาไล่สีเข้มจากขอบล่างขึ้นบน: กลืนขอบภาพกับพื้นการ์ด + อ่านชื่อหมวดชัด */}
            <span className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[#0e1a24] via-[#0e1a24]/60 to-transparent" />
            {active && (
              <motion.span
                layoutId="muscle-card-active"
                className="pointer-events-none absolute inset-0 rounded-[14px] bg-emerald-400/[0.06] ring-1 ring-inset ring-emerald-300/20"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            <span className="absolute inset-x-2 bottom-1.5 flex items-end justify-between gap-1">
              <span className="truncate text-xs font-extrabold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:text-sm">
                {t(`anatomy.bodyParts.${key}`)}
              </span>
              <span
                className={`shrink-0 rounded-md bg-black/60 px-1.5 text-[10px] font-bold tabular-nums leading-4 ring-1 ${
                  active ? 'text-emerald-300 ring-emerald-400/60' : 'text-slate-200 ring-white/10'
                }`}
              >
                {counts[key]}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
})
