import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen, ExternalLink, Info } from 'lucide-react'
import { NUTRITION_SOURCES, RDI_SOURCE, sourcesOf } from '../utils/nutritionSources'

function SourceLink({ linkKey, url }) {
  const { t } = useTranslation()
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-sky-300 underline-offset-2 hover:text-sky-200 hover:underline"
    >
      {t(`meal.sources.links.${linkKey}`)}
      <ExternalLink className="h-3 w-3" aria-hidden />
    </a>
  )
}

// กล่องอ้างอิงใต้ผลวิเคราะห์อาหาร: ป้ายแหล่งข้อมูลที่ใช้ + ปุ่ม (i) เปิดดูที่มา ลิงก์ฐานข้อมูล เกณฑ์ Thai RDI และข้อจำกัดของค่าประมาณ
export default function NutritionCitation({ items }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const detailsId = useId()
  const sources = sourcesOf(items)
  if (!sources.length) return null

  return (
    <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.04] px-3 py-2.5 text-xs">
      <div className="flex items-center gap-2">
        <BookOpen className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="text-slate-400">{t('meal.sources.label')}</span>
          {sources.map((key) => (
            <span key={key} className="rounded-full border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 font-medium text-sky-200">
              {t(`meal.sources.${key}.badge`)}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={detailsId}
          aria-label={t(open ? 'meal.sources.hide' : 'meal.sources.show')}
          title={t(open ? 'meal.sources.hide' : 'meal.sources.show')}
          className={`shrink-0 rounded-full p-1 transition-colors ${open ? 'bg-sky-400/20 text-sky-200' : 'text-slate-400 hover:bg-white/10 hover:text-sky-200'}`}
        >
          <Info className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{t('meal.sources.disclaimerShort')}</p>

      {open && (
        <div id={detailsId} className="mt-2.5 space-y-2.5 border-t border-white/10 pt-2.5 leading-relaxed text-slate-400">
          {sources.map((key) => (
            <div key={key}>
              <p className="font-medium text-slate-200">{t(`meal.sources.${key}.title`)}</p>
              <p>{t(`meal.sources.${key}.description`)}</p>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {NUTRITION_SOURCES[key].links.map((link) => (
                  <SourceLink key={link.key} linkKey={link.key} url={link.url} />
                ))}
              </div>
            </div>
          ))}
          <div>
            <p className="font-medium text-slate-200">{t('meal.sources.thaiRdi.title')}</p>
            <p>{t('meal.sources.thaiRdi.description')}</p>
            <div className="mt-1">
              <SourceLink linkKey={RDI_SOURCE.key} url={RDI_SOURCE.url} />
            </div>
          </div>
          <div className="rounded-lg bg-amber-400/[0.06] px-2.5 py-2 text-amber-100/80">
            <p className="font-medium text-amber-200">{t('meal.sources.disclaimerTitle')}</p>
            <p>{t('meal.sources.disclaimer')}</p>
            <p className="mt-1">{t('meal.sources.confidenceHelp')}</p>
          </div>
        </div>
      )}
    </div>
  )
}
