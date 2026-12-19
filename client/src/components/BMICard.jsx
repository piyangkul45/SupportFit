import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { Gauge, UserRound } from 'lucide-react'
import { bmiMarkerPercent, bmiScaleSegments, getBMI } from '../utils/bmi'

// สีต่อหมวด: ป้ายสถานะ (badge), ตัวเลข และช่วงบนแถบสเกล
const TONES = {
  underweight: { badge: 'border-sky-400/30 bg-sky-400/10 text-sky-300', text: 'text-sky-300', bar: 'bg-sky-400' },
  normal: { badge: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300', text: 'text-emerald-300', bar: 'bg-emerald-400' },
  overweight: { badge: 'border-amber-400/30 bg-amber-400/10 text-amber-300', text: 'text-amber-300', bar: 'bg-amber-400' },
  obese1: { badge: 'border-orange-400/30 bg-orange-400/10 text-orange-300', text: 'text-orange-300', bar: 'bg-orange-500' },
  obese2: { badge: 'border-rose-400/30 bg-rose-400/10 text-rose-300', text: 'text-rose-300', bar: 'bg-rose-500' },
}

const SEGMENTS = bmiScaleSegments()

// ตัวเลข BMI + ป้ายหมวด + แถบสเกล 15–35 (กว้างเต็มคอนเทนเนอร์ ไม่ล้นจอ 375px)
// variant 'card' = การ์ดบน Dashboard (มีปุ่มไปตั้งค่าโปรไฟล์เมื่อข้อมูลไม่ครบ)
// variant 'inline' = แผงใน Profile modal (คำนวณสดจากค่าที่กำลังกรอก)
function BMICard({ weightKg, heightCm, onOpenProfile, variant = 'card' }) {
  const { t } = useTranslation()
  const result = getBMI(weightKg, heightCm)
  const tone = result && TONES[result.category]
  const isCard = variant === 'card'

  return (
    <section className={isCard ? 'glass-card p-5' : 'glass-panel p-4'} aria-labelledby={`bmi-title-${variant}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 id={`bmi-title-${variant}`} className="card-title">
          <span className="icon-tile border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
            <Gauge className="h-4 w-4" aria-hidden />
          </span>
          {t('bmi.title')}
        </h3>
        {result && (
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone.badge}`}>
            {t(`bmi.categories.${result.category}`)}
          </span>
        )}
      </div>

      {result ? (
        <div className="mt-3 min-w-0">
          <p className="flex items-baseline gap-1.5">
            <span className={`text-3xl font-bold tabular-nums ${tone.text}`}>{result.bmi.toFixed(1)}</span>
            <span className="text-xs text-slate-500">{t('bmi.unit')}</span>
          </p>

          <div className="relative mt-4 pt-2" role="img" aria-label={t('bmi.scaleLabel', { value: result.bmi.toFixed(1) })}>
            <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
              {SEGMENTS.map((segment) => (
                <div
                  key={segment.id}
                  className={`${TONES[segment.id].bar} ${segment.id === result.category ? 'opacity-100' : 'opacity-35'}`}
                  style={{ width: `${segment.width}%` }}
                />
              ))}
            </div>
            {/* ตัวชี้ตำแหน่ง: clamp ขอบให้อยู่ในแถบเสมอ */}
            <span
              aria-hidden
              className="absolute top-0 h-6 w-1 -translate-x-1/2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)]"
              style={{ left: `clamp(2px, ${bmiMarkerPercent(result.bmi)}%, calc(100% - 2px))` }}
            />
            <div className="relative mt-1.5 h-4 text-[10px] tabular-nums text-slate-500" aria-hidden>
              {SEGMENTS.slice(1).map((segment) => (
                <span
                  key={segment.id}
                  className="absolute -translate-x-1/2"
                  style={{ left: `${bmiMarkerPercent(segment.start)}%` }}
                >
                  {segment.start}
                </span>
              ))}
            </div>
          </div>

          <p className="mt-2 text-[11px] leading-snug text-slate-500">{t('bmi.note')}</p>
        </div>
      ) : (
        <div className="mt-3 flex flex-col items-start gap-3">
          <p className="text-sm text-slate-400">{t(isCard ? 'bmi.missing' : 'bmi.missingInline')}</p>
          {isCard && onOpenProfile && (
            <button type="button" onClick={onOpenProfile} className="btn-ghost inline-flex items-center gap-1.5 text-sm">
              <UserRound className="h-4 w-4" aria-hidden />
              {t('bmi.openProfile')}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

export default memo(BMICard)
