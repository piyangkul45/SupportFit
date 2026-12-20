import { useTranslation } from 'react-i18next'
import { memo, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Activity, Flame, ScanLine, TrendingUp } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formAccuracy, getDailyMacroSeries, getExerciseNames, getExerciseSeries, getFormAccuracySeries } from '../utils/analytics'
import AnimatedNumber from './AnimatedNumber'
import AnalyticsSkeleton from './AnalyticsSkeleton'
import { HistoryLog, MacroHistoryCard, WeeklyCaloriesCard, WeightTrendCard } from './StatsCards'
import { getFoodLogs, getWorkoutLogs } from '../utils/api'
import { ALL_TIME, sinceForRange } from '../utils/stats'

// ช่วงเวลา -> จำนวนวัน ('all' = ไม่จำกัด)
const rangeDays = (range) => (range === ALL_TIME ? Infinity : range)

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(16, 20, 29, 0.92)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '0.75rem',
  color: '#e2e8f0',
  backdropFilter: 'blur(12px)',
  boxShadow: '0 12px 32px -12px rgba(0,0,0,0.7)',
}
const AXIS_TICK = { fontSize: 11, fill: '#64748b' }
const LEGEND_STYLE = { fontSize: 12, color: '#cbd5e1', paddingTop: 8 }
const AXIS_LABEL = { fontSize: 11, fill: '#64748b' }

// เส้นกราฟไล่สี + พื้นที่ใต้เส้นจางลงด้านล่าง
function GradientDefs({ id, from, to }) {
  return (
    <defs>
      <linearGradient id={`${id}-stroke`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor={from} />
        <stop offset="100%" stopColor={to} />
      </linearGradient>
      <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={from} stopOpacity={0.35} />
        <stop offset="100%" stopColor={to} stopOpacity={0} />
      </linearGradient>
    </defs>
  )
}

function StatTile({ Icon, label, value, unit, decimals = 0, tone, delay }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, type: 'spring', stiffness: 260, damping: 28 }}
      className="glass-card flex items-center gap-3 p-4"
    >
      <span className={`icon-tile h-10 w-10 ${tone}`}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-slate-500">{label}</p>
        <p className="text-xl font-bold text-white">
          <AnimatedNumber value={value} decimals={decimals} />
          <span className="ml-1 text-xs font-medium text-slate-500">{unit}</span>
        </p>
      </div>
    </motion.div>
  )
}

function ChartCard({ title, Icon, tone, action, empty, emptyText, children, delay }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, type: 'spring', stiffness: 240, damping: 28 }}
      className="glass-card p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="card-title">
          <span className={`icon-tile ${tone}`}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          {title}
        </h3>
        {action}
      </div>
      {empty ? (
        <p className="flex h-[260px] items-center justify-center rounded-xl border border-dashed border-white/10 text-sm text-slate-500">
          {emptyText}
        </p>
      ) : (
        children
      )}
    </motion.section>
  )
}

function FormAccuracyTooltip({ active, payload, t }) {
  if (!active || !payload?.length) return null
  const { date, accuracy, correct_reps, incorrect_reps } = payload[0].payload
  return (
    <div style={TOOLTIP_STYLE} className="px-3 py-2 text-xs">
      <p className="text-slate-400">{date}</p>
      <p className="text-base font-bold tabular-nums text-white">{accuracy}%</p>
      <p>{t('analytics.form.reps', { correct: correct_reps, total: correct_reps + incorrect_reps })}</p>
    </div>
  )
}

// ความถูกต้องของท่าจาก AI Workout Tracker รายวัน: เลือกรวมทุกท่าหรือดูทีละท่า
function FormAccuracyCard({ workoutLogs, delay }) {
  const { t } = useTranslation()
  const names = useMemo(() => getExerciseNames(workoutLogs.filter((log) => formAccuracy(log) !== null)), [workoutLogs])
  const [chosen, setChosen] = useState('')
  const exercise = names.includes(chosen) ? chosen : ''
  const series = useMemo(() => getFormAccuracySeries(workoutLogs, exercise), [workoutLogs, exercise])
  const correct = series.reduce((sum, day) => sum + day.correct_reps, 0)
  const incorrect = series.reduce((sum, day) => sum + day.incorrect_reps, 0)

  return (
    <ChartCard
      title={t('analytics.form.title')}
      Icon={ScanLine}
      tone="border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
      empty={series.length === 0}
      emptyText={t('analytics.form.empty')}
      delay={delay}
      action={
        names.length > 0 && (
          <select
            value={exercise}
            onChange={(e) => setChosen(e.target.value)}
            aria-label={t('analytics.form.title')}
            className="max-w-[12rem] rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-100 outline-none focus:border-emerald-400/60"
          >
            <option value="" className="bg-obsidian-raised">
              {t('analytics.form.all')}
            </option>
            {names.map((name) => (
              <option key={name} value={name} className="bg-obsidian-raised">
                {name}
              </option>
            ))}
          </select>
        )
      }
    >
      <p className="mb-3 flex flex-wrap items-baseline gap-x-2 text-sm text-slate-400">
        <span className="text-2xl font-bold tabular-nums text-white">
          {formAccuracy({ correct_reps: correct, incorrect_reps: incorrect })}%
        </span>
        {t('analytics.form.reps', { correct, total: correct + incorrect })}
      </p>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <GradientDefs id="form" from="#34d399" to="#10b981" />
          <CartesianGrid strokeDasharray="3 6" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="date" tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" width={44} tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <Tooltip content={<FormAccuracyTooltip t={t} />} cursor={{ stroke: 'rgba(255,255,255,0.15)' }} />
          {/* สีเส้นเป็นสีทึบ: เส้นแนวนอน (ค่าเท่ากันทุกวัน) ใช้ gradient แบบ bounding box แล้วจะไม่แสดง */}
          <Area
            type="linear"
            dataKey="accuracy"
            name={t('analytics.form.title')}
            stroke="#34d399"
            fill="url(#form-fill)"
            strokeWidth={2}
            dot={{ r: 4, fill: '#34d399', strokeWidth: 0 }}
            activeDot={{ r: 6 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

// แท็บ "สถิติ": สรุปตัวเลข, แนวโน้มน้ำหนักตัว, แคลอรี In/Out 7 วัน, Progressive Overload, ประวัติแคลอรี และประวัติรายวัน
// user: โปรไฟล์ (น้ำหนักตัว, เป้าหมายแคลอรี) ; onProfileWeight(kg): บันทึกน้ำหนักวันล่าสุดแล้ว ให้ Dashboard อัปเดตโปรไฟล์
function AnalyticsPage({ workoutLogs, foodLogs, loading, user, onProfileWeight }) {
  const { t } = useTranslation()
  const exerciseNames = useMemo(() => getExerciseNames(workoutLogs), [workoutLogs])
  const [chosenExercise, setChosenExercise] = useState('')
  // ท่าที่เลือกไว้ไม่มีแล้ว (ยังไม่เคยเลือก/ถูกลบ) -> ใช้ท่าแรก (คำนวณตอน render ไม่ต้อง setState ใน effect)
  const selectedExercise = exerciseNames.includes(chosenExercise) ? chosenExercise : (exerciseNames[0] ?? '')

  const exerciseSeries = useMemo(
    () => getExerciseSeries(workoutLogs, selectedExercise),
    [workoutLogs, selectedExercise]
  )
  const macroSeries = useMemo(() => getDailyMacroSeries(foodLogs), [foodLogs])

  const best1rm = exerciseSeries.reduce((max, point) => Math.max(max, point.estimated_1rm || 0), 0)
  const averageCalories = macroSeries.length
    ? macroSeries.reduce((sum, point) => sum + (point.calories || 0), 0) / macroSeries.length
    : 0

  // ---- ข้อมูลตามช่วงเวลา (แคลอรีเข้า/ออก, ประวัติแคลอรี & โปรตีน, ประวัติย้อนหลัง) ----
  // แต่ละการ์ดเลือกช่วงเอง โหลดจาก Supabase ครั้งเดียวให้ครอบคลุมช่วงที่ยาวที่สุด (?since=) แล้วกรองต่อในการ์ด
  // ช่วงที่โหลดไว้แล้ว (covered) ไม่โหลดซ้ำ ; เปิดแท็บใหม่ = โหลดใหม่ (เห็นรายการที่เพิ่ง เพิ่ม/แก้/ลบ บน Dashboard)
  const [ranges, setRanges] = useState({ calories: 7, macros: 30, history: 30 })
  // failed = ช่วงที่โหลดไม่สำเร็จล่าสุด (ไม่วนโหลดซ้ำ เลือกช่วงอื่นแล้วค่อยลองใหม่)
  const [rangeData, setRangeData] = useState({ covered: 0, failed: null, foodLogs: [], workoutLogs: [] })
  const userId = user?.id
  const needed = Math.max(...Object.values(ranges).map(rangeDays))
  const isFetchingRange = Boolean(userId) && needed > rangeData.covered && rangeData.failed !== needed

  useEffect(() => {
    if (!isFetchingRange) return undefined
    let cancelled = false
    const since = needed === Infinity ? undefined : sinceForRange(needed)
    Promise.all([getFoodLogs(userId, since), getWorkoutLogs(userId, since)])
      .then(([foods, workouts]) => !cancelled && setRangeData({ covered: needed, failed: null, foodLogs: foods, workoutLogs: workouts }))
      .catch((err) => {
        console.error('โหลดข้อมูลตามช่วงเวลาไม่สำเร็จ', err)
        if (!cancelled) setRangeData((prev) => ({ ...prev, failed: needed }))
      })
    return () => {
      cancelled = true
    }
  }, [isFetchingRange, userId, needed])

  // ยังไม่ได้โหลด/โหลดไม่สำเร็จ -> ใช้ข้อมูลที่ Dashboard โหลดไว้แทน
  const rangeFoodLogs = rangeData.covered ? rangeData.foodLogs : foodLogs
  const rangeWorkoutLogs = rangeData.covered ? rangeData.workoutLogs : workoutLogs
  const isLoadingRange = (range) => isFetchingRange && rangeDays(range) > rangeData.covered
  const setRange = (card) => (range) => setRanges((prev) => ({ ...prev, [card]: range }))

  if (loading) return <AnalyticsSkeleton />

  return (
    <div className="space-y-5">
      <div className="mb-1">
        <h1 className="text-2xl font-bold tracking-tight text-white">{t('nav.analytics')}</h1>
        <p className="mt-1 text-sm text-slate-400">{t('analytics.subtitle')}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile
          Icon={Activity}
          label={t('analytics.totalSessions')}
          value={workoutLogs.length}
          unit=""
          tone="border-cyan-400/20 bg-cyan-400/10 text-cyan-300"
          delay={0}
        />
        <StatTile
          Icon={TrendingUp}
          label={selectedExercise ? t('analytics.best1rm', { name: selectedExercise }) : t('analytics.best1rmShort')}
          value={best1rm}
          decimals={1}
          unit={t('common.units.kg')}
          tone="border-violet-400/20 bg-violet-400/10 text-violet-300"
          delay={0.05}
        />
        <StatTile
          Icon={Flame}
          label={t('analytics.avgCalories')}
          value={Math.round(averageCalories)}
          unit={t('common.units.kcal')}
          tone="border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
          delay={0.1}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <WeightTrendCard onProfileWeight={onProfileWeight} delay={0.12} />
        <WeeklyCaloriesCard
          foodLogs={rangeFoodLogs}
          workoutLogs={rangeWorkoutLogs}
          bodyWeightKg={user?.weight_kg}
          targetCalories={user?.target_calories ?? 2000}
          range={ranges.calories}
          onRangeChange={setRange('calories')}
          loading={isLoadingRange(ranges.calories)}
          delay={0.15}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard
          title={t('analytics.progressiveOverload')}
          Icon={TrendingUp}
          tone="border-cyan-400/20 bg-gradient-to-br from-cyan-400/15 to-violet-500/15 text-cyan-300"
          empty={exerciseSeries.length === 0}
          emptyText={t('analytics.noWorkoutData')}
          delay={0.12}
          action={
            exerciseNames.length > 0 && (
              <select
                value={selectedExercise}
                onChange={(e) => setChosenExercise(e.target.value)}
                aria-label={t('analytics.progressiveOverload')}
                className="max-w-[12rem] rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-100 outline-none focus:border-cyan-400/60"
              >
                {exerciseNames.map((name) => (
                  <option key={name} value={name} className="bg-obsidian-raised">
                    {name}
                  </option>
                ))}
              </select>
            )
          }
        >
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={exerciseSeries} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
              <GradientDefs id="orm" from="#22d3ee" to="#38bdf8" />
              <GradientDefs id="vol" from="#a855f7" to="#d946ef" />
              <CartesianGrid strokeDasharray="3 6" stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="date" tick={AXIS_TICK} axisLine={false} tickLine={false} />
              <YAxis
                yAxisId="left"
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
                label={{ value: t('analytics.oneRmAxis'), angle: -90, position: 'insideLeft', ...AXIS_LABEL }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
                label={{ value: t('analytics.volumeAxis'), angle: 90, position: 'insideRight', ...AXIS_LABEL }}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ stroke: 'rgba(255,255,255,0.15)' }} />
              <Legend wrapperStyle={LEGEND_STYLE} iconType="circle" iconSize={8} />
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="estimated_1rm"
                name={t('analytics.estimated1rm')}
                stroke="url(#orm-stroke)"
                fill="url(#orm-fill)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#22d3ee', strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                connectNulls
              />
              <Area
                yAxisId="right"
                type="monotone"
                dataKey="volume_load"
                name={t('analytics.volumeLoad')}
                stroke="url(#vol-stroke)"
                fill="url(#vol-fill)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#a855f7', strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                connectNulls
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <MacroHistoryCard
          foodLogs={rangeFoodLogs}
          targetCalories={user?.target_calories ?? 2000}
          targetProtein={user?.target_protein ?? 150}
          range={ranges.macros}
          onRangeChange={setRange('macros')}
          loading={isLoadingRange(ranges.macros)}
          delay={0.18}
        />
      </div>

      <FormAccuracyCard workoutLogs={rangeWorkoutLogs.length > workoutLogs.length ? rangeWorkoutLogs : workoutLogs} delay={0.2} />

      <HistoryLog
        foodLogs={rangeFoodLogs}
        workoutLogs={rangeWorkoutLogs}
        bodyWeightKg={user?.weight_kg}
        range={ranges.history}
        onRangeChange={setRange('history')}
        loading={isLoadingRange(ranges.history)}
        delay={0.22}
      />
    </div>
  )
}

// props เดิม = ไม่ render ใหม่เมื่อ Dashboard render (เช่น ตอน toast/modal เปลี่ยน)
export default memo(AnalyticsPage)
