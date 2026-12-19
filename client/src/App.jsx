import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Bot, ChartColumn, LayoutDashboard, Salad, Trophy, Users } from 'lucide-react'
import RestTimer from './components/RestTimer'
import LogsList from './components/LogsList'
import MacroDashboard from './components/MacroDashboard'
import BMICard from './components/BMICard'
import AuthPage from './components/AuthPage'
import Header from './components/Header'
import Programs from './pages/Programs'
import NutritionPage from './pages/NutritionPage'
import AICoachPage from './pages/AICoachPage'
import CommunityPage from './pages/CommunityPage'
import { pathForTab, tabFromPath } from './utils/routes'
import TodayRoutineCard from './components/TodayRoutineCard'
import AnalyticsSkeleton from './components/AnalyticsSkeleton'
import EditLogModal from './components/EditLogModal'
import ProfileModal from './components/ProfileModal'
import Toast from './components/Toast'
import BrandMark from './components/BrandMark'
import { AuthProvider, useAuth } from './context/AuthContext'
import useCoachChat from './hooks/useCoachChat'
import { speak } from './utils/speech'
import { isToday, localDateString } from './utils/date'
import { calculateCaloriesBurned, estimateWorkoutCalories, logToActivity } from './utils/calories'
import WorkoutTracker from './components/WorkoutTracker'
import { countSetsByExercise } from './utils/programs'
import {
  getMe,
  getTodayRoutine,
  updateProfile,
  getWorkoutLogs,
  createWorkoutLog,
  updateWorkoutLog,
  deleteWorkoutLog,
  getFoodLogs,
  createFoodLog,
  updateFoodLog,
  deleteFoodLog,
} from './utils/api'

// กราฟ (recharts) โหลดเมื่อเปิดแท็บ Analytics ครั้งแรก ไม่ถ่วงการโหลดหน้าแรก
const AnalyticsPage = lazy(() => import('./components/AnalyticsPage'))

const REST_DURATION = 90

const TABS = [
  { id: 'home', labelKey: 'nav.dashboard', Icon: LayoutDashboard },
  { id: 'nutrition', labelKey: 'nav.nutrition', Icon: Salad },
  { id: 'programs', labelKey: 'nav.programs', Icon: Trophy },
  { id: 'coach', labelKey: 'nav.coach', Icon: Bot },
  { id: 'community', labelKey: 'nav.community', Icon: Users },
  { id: 'analytics', labelKey: 'nav.analytics', Icon: ChartColumn },
]

const WORKOUT_ONLY = ['workout']

const nameOf = (kind, log) => (kind === 'workout' ? log.exercise_name : log.food_name)
const sumOf = (rows, field) => rows.reduce((sum, row) => sum + (row[field] || 0), 0)

// การ์ดในหน้าเลื่อนขึ้นทีละใบ (stagger)
const STAGGER = { animate: { transition: { staggerChildren: 0.06 } } }
const RISE = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 28 } },
}
const PAGE = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.16 } },
}

const Greeting = memo(function Greeting({ userName }) {
  const { t, i18n } = useTranslation()
  const hour = new Date().getHours()
  const period = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  const today = new Date().toLocaleDateString(i18n.resolvedLanguage === 'th' ? 'th-TH' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <motion.div variants={RISE} className="mb-5">
      <p className="text-xs font-medium uppercase tracking-wider text-emerald-300/80">{today}</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
        {userName ? (
          t(`dashboard.greeting.${period}`, { name: userName })
        ) : (
          <span className="skeleton inline-block h-8 w-56 align-middle" />
        )}
      </h1>
    </motion.div>
  )
})

// เนื้อหาแต่ละแท็บ + อนิเมชันเปลี่ยนหน้า (memo: state ของ Dashboard อย่าง toast/modal ไม่ทำให้ส่วนนี้ render ใหม่)
const DashboardPages = memo(function DashboardPages({
  activeTab,
  user,
  routine,
  isLoadingRoutine,
  setsDoneToday,
  routineExercise,
  selectExercise,
  goToPrograms,
  loadRoutine,
  notify,
  isResting,
  totalsToday,
  caloriesOutToday,
  workoutLogs,
  foodLogs,
  isLoadingLogs,
  handleSaveItems,
  handleSaveMeal,
  handleSaveWorkout,
  handleProfileWeight,
  handleRestFinish,
  openEditor,
  handleDelete,
  openProfile,
  coach,
}) {
  return (
    <AnimatePresence mode="wait">
      {activeTab === 'home' && (
        <motion.div key="home" variants={PAGE} initial="initial" animate="animate" exit="exit">
          <motion.div variants={STAGGER} initial="initial" animate="animate">
            <Greeting userName={user?.name} />

            {/* min-w-0: คอลัมน์ grid ไม่ขยายตามเนื้อหาที่กว้างกว่าจอ (เดิมดันหน้า Dashboard กว้าง 500px บนมือถือ) */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="min-w-0 space-y-5 lg:col-span-7">
                <motion.div variants={RISE}>
                  <TodayRoutineCard
                    routine={routine}
                    loading={isLoadingRoutine}
                    setsDone={setsDoneToday}
                    selectedExercise={routineExercise}
                    onSelectExercise={selectExercise}
                    onChooseProgram={goToPrograms}
                  />
                </motion.div>
                <motion.div variants={RISE}>
                  <WorkoutTracker
                    bodyWeightKg={user?.weight_kg}
                    onSave={handleSaveWorkout}
                    onSaveVoice={handleSaveItems}
                    exerciseHint={routineExercise}
                    onClearHint={selectExercise}
                  />
                </motion.div>
                <AnimatePresence>
                  {isResting && (
                    <RestTimer
                      key="rest"
                      duration={REST_DURATION}
                      active={isResting}
                      onFinish={handleRestFinish}
                    />
                  )}
                </AnimatePresence>
              </div>

              <div className="min-w-0 space-y-5 lg:col-span-5">
                <motion.div variants={RISE}>
                  <BMICard weightKg={user?.weight_kg} heightCm={user?.height_cm} onOpenProfile={openProfile} />
                </motion.div>
                <motion.div variants={RISE}>
                  <MacroDashboard
                    totals={totalsToday}
                    caloriesOut={caloriesOutToday}
                    targetCalories={user?.target_calories ?? 2000}
                    targetProtein={user?.target_protein ?? 150}
                    targetCarbs={user?.target_carbs}
                    targetFat={user?.target_fat}
                    loading={isLoadingLogs}
                  />
                </motion.div>
                <motion.div variants={RISE}>
                  {/* รายการอาหารย้ายไปหน้าโภชนาการ (/nutrition) */}
                  <LogsList
                    workoutLogs={workoutLogs}
                    loading={isLoadingLogs}
                    onEdit={openEditor}
                    onDelete={handleDelete}
                    kinds={WORKOUT_ONLY}
                  />
                </motion.div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}

      {activeTab === 'programs' && (
        <motion.div key="programs" variants={PAGE} initial="initial" animate="animate" exit="exit">
          <Programs onActiveProgramChange={loadRoutine} notify={notify} />
        </motion.div>
      )}

      {activeTab === 'nutrition' && (
        <motion.div key="nutrition" variants={PAGE} initial="initial" animate="animate" exit="exit">
          <NutritionPage
            user={user}
            totals={totalsToday}
            foodLogs={foodLogs}
            loading={isLoadingLogs}
            onSaveMeal={handleSaveMeal}
            onEdit={openEditor}
            onDelete={handleDelete}
          />
        </motion.div>
      )}

      {activeTab === 'coach' && (
        <motion.div key="coach" variants={PAGE} initial="initial" animate="animate" exit="exit">
          <AICoachPage coach={coach} />
        </motion.div>
      )}

      {activeTab === 'community' && (
        <motion.div key="community" variants={PAGE} initial="initial" animate="animate" exit="exit">
          <CommunityPage userName={user?.name} />
        </motion.div>
      )}

      {activeTab === 'analytics' && (
        <motion.div key="analytics" variants={PAGE} initial="initial" animate="animate" exit="exit">
          <Suspense fallback={<AnalyticsSkeleton />}>
            <AnalyticsPage
              workoutLogs={workoutLogs}
              foodLogs={foodLogs}
              loading={isLoadingLogs}
              user={user}
              onProfileWeight={handleProfileWeight}
            />
          </Suspense>
        </motion.div>
      )}
    </AnimatePresence>
  )
})

function Dashboard() {
  const { t, i18n } = useTranslation()
  const [user, setUser] = useState(null)
  const [workoutLogs, setWorkoutLogs] = useState([])
  const [foodLogs, setFoodLogs] = useState([])
  const [isLoadingLogs, setIsLoadingLogs] = useState(true)
  const [toast, setToast] = useState(null)
  const [isResting, setIsResting] = useState(false)
  // แท็บเริ่มต้นตาม URL (เช่น เปิด /nutrition ตรง ๆ หรือรีเฟรชหน้า) ดู utils/routes.js
  const [activeTab, setActiveTab] = useState(() => tabFromPath(window.location.pathname))
  const [editing, setEditing] = useState(null) // { kind: 'workout' | 'food', log }
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const [routine, setRoutine] = useState(null) // GET /api/users/me/active-program/today
  const [isLoadingRoutine, setIsLoadingRoutine] = useState(true)
  const [selectedExercise, setSelectedExercise] = useState(null) // ท่าที่แตะเลือกไว้ใน "ตารางฝึกวันนี้"

  const didInitUserRef = useRef(false)

  const userId = user?.id ?? null
  const coach = useCoachChat(userId)

  // toast: parts = [{ key, params?, icon? }] แปลตอนแสดง (สลับภาษาแล้วข้อความเปลี่ยนตาม)
  const notify = useCallback((type, ...parts) => setToast({ type, parts, id: Date.now() + Math.random() }), [])
  const closeToast = useCallback(() => setToast(null), [])

  // โหลดโปรไฟล์ผู้ใช้ (ตาราง users) ของบัญชีที่ล็อกอินอยู่
  useEffect(() => {
    if (didInitUserRef.current) return
    didInitUserRef.current = true

    async function initUser() {
      try {
        const me = await getMe()
        setUser(me)
      } catch (err) {
        console.error('ไม่สามารถเตรียมผู้ใช้งานได้', err)
        setIsLoadingLogs(false)
        notify('error', { key: 'dashboard.feedback.backendDown' })
      }
    }
    initUser()
  }, [notify])

  const refreshLogs = useCallback(async (id) => {
    const targetId = id ?? userId
    if (!targetId) return
    try {
      const [workouts, foods] = await Promise.all([
        getWorkoutLogs(targetId),
        getFoodLogs(targetId),
      ])
      setWorkoutLogs(workouts)
      setFoodLogs(foods)
    } catch (err) {
      console.error('โหลดข้อมูลล้มเหลว', err)
    } finally {
      setIsLoadingLogs(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  useEffect(() => {
    if (userId) refreshLogs(userId)
  }, [userId, refreshLogs])

  // ---- ตารางฝึกวันนี้ (โปรแกรมที่ใช้อยู่) ----
  // วันที่ตามเครื่องผู้ใช้ เปิดแอปค้างข้ามวันแล้วกลับมาที่แท็บ = โหลดตารางของวันใหม่
  const loadRoutine = useCallback(async () => {
    try {
      setRoutine(await getTodayRoutine(localDateString()))
    } catch (err) {
      console.error('โหลดตารางฝึกวันนี้ไม่สำเร็จ', err)
      setRoutine(null)
    } finally {
      setIsLoadingRoutine(false)
    }
  }, [])

  useEffect(() => {
    if (!userId) return undefined
    loadRoutine()
    const onVisible = () => document.visibilityState === 'visible' && loadRoutine()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId, loadRoutine])

  const routineExercises = useMemo(
    () => (routine?.today && !routine.today.is_rest_day ? routine.today.day.exercises : []),
    [routine]
  )
  // ท่าที่เลือกไว้ใช้เป็น hint ของคำสั่งเสียงเฉพาะเมื่อยังอยู่ในตารางวันนี้ (เปลี่ยนโปรแกรม/ข้ามวัน = ไม่ใช้)
  const routineExercise = routineExercises.some((exercise) => exercise.exercise_name === selectedExercise)
    ? selectedExercise
    : null
  const selectExercise = useCallback((name) => setSelectedExercise(name), [])

  // ---- เปลี่ยนแท็บ = เปลี่ยน URL (History API) ; ปุ่มย้อนกลับ/ไปข้างหน้าของเบราว์เซอร์ = เปลี่ยนแท็บตาม ----
  const navigate = useCallback((tab) => {
    const path = pathForTab(tab)
    if (window.location.pathname !== path) window.history.pushState({ tab }, '', path + window.location.search)
    setActiveTab(tab)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  useEffect(() => {
    // path ที่ไม่รู้จัก (เช่น /abc) แก้เป็น path ของแท็บจริงโดยไม่เพิ่มประวัติ
    const canonical = pathForTab(tabFromPath(window.location.pathname))
    if (window.location.pathname !== canonical) window.history.replaceState(null, '', canonical + window.location.search)
    const onPopState = () => setActiveTab(tabFromPath(window.location.pathname))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])
  const goToPrograms = useCallback(() => navigate('programs'), [navigate])

  // บันทึกรายการที่ผู้ใช้ตรวจ/แก้ใน preview แล้ว (ผลจาก /api/parse) คืน boolean[] ว่ารายการไหนสำเร็จ
  // ท่าออกกำลังกายคำนวณแคลอรีที่เผาผลาญจาก MET ของท่า (utils/calories.js) แล้วใส่เข้า state ทันที
  // -> Calories Out / แคลอรีคงเหลือบน Dashboard อัปเดตก่อนโหลดรายการใหม่เสร็จ
  const handleSaveItems = useCallback(
    async (items) => {
      if (!userId) {
        notify('error', { key: 'dashboard.feedback.notReady' })
        return items.map(() => false)
      }

      const results = []
      const parts = []
      let hasWorkout = false
      for (const parsed of items) {
        try {
          if (parsed.type === 'workout') {
            // คำสั่งเสียงมีแค่น้ำหนัก/ครั้ง/เซต จึงนับเป็นเวท/สตรีทเวิร์กเอาต์ (ท่าที่ไม่รู้จัก = เวทเทรนนิ่ง)
            const activity = logToActivity({ exercise_name: parsed.exercise_name, sets: parsed.sets })
            if (activity.category === 'cardio') Object.assign(activity, { category: 'strength', met: undefined })
            const { is_volume_pr, is_1rm_pr, ...log } = await createWorkoutLog({
              user_id: userId,
              exercise_name: parsed.exercise_name,
              weight_kg: parsed.weight_kg,
              reps: parsed.reps,
              sets: parsed.sets,
              activity_type: activity.category,
              calories_burned: calculateCaloriesBurned(activity, user?.weight_kg),
            })
            setWorkoutLogs((prev) => [log, ...prev])
            const saved = { is_volume_pr, is_1rm_pr }
            hasWorkout = true
            parts.push({ key: 'dashboard.feedback.logged', params: { name: parsed.exercise_name } })
            if (saved.is_volume_pr) parts.push({ key: 'dashboard.feedback.volumePr', icon: '🏆' })
            if (saved.is_1rm_pr) parts.push({ key: 'dashboard.feedback.oneRmPr', icon: '🏆' })
          } else {
            await createFoodLog({
              user_id: userId,
              food_name: parsed.food_name,
              calories: parsed.calories,
              protein: parsed.protein,
              carbs: parsed.carbs,
              fat: parsed.fat,
            })
            parts.push({ key: 'dashboard.feedback.logged', params: { name: parsed.food_name } })
          }
          results.push(true)
        } catch (err) {
          console.error(err)
          results.push(false)
        }
      }

      if (hasWorkout) {
        parts.push({ key: 'dashboard.feedback.restStarted', params: { seconds: REST_DURATION } })
        setIsResting(true)
      }
      if (results.includes(false)) {
        notify('error', ...parts, { key: 'dashboard.feedback.saveFailed' })
      } else {
        notify('success', ...parts)
      }
      if (parts.length) speak(parts.map((part) => t(part.key, part.params)).join(' '), i18n.resolvedLanguage)

      refreshLogs()
      return results
    },
    [userId, user?.weight_kg, refreshLogs, t, i18n, notify]
  )

  // บันทึกเมนูที่ AI Meal Logger วิเคราะห์ (name, *_g) เป็น food_logs คืน boolean[] ว่ารายการไหนสำเร็จ
  const handleSaveMeal = useCallback(
    async (items) => {
      if (!userId) {
        notify('error', { key: 'dashboard.feedback.notReady' })
        return items.map(() => false)
      }

      const results = await Promise.all(
        items.map((item) =>
          createFoodLog({
            user_id: userId,
            food_name: item.name,
            calories: item.calories,
            protein: item.protein_g,
            carbs: item.carbs_g,
            fat: item.fat_g,
          }).then(
            () => true,
            (err) => {
              console.error(err)
              return false
            }
          )
        )
      )

      const parts = items
        .filter((_, index) => results[index])
        .map((item) => ({ key: 'dashboard.feedback.logged', params: { name: item.name } }))
      if (results.includes(false)) notify('error', ...parts, { key: 'dashboard.feedback.saveFailed' })
      else notify('success', ...parts)

      refreshLogs()
      return results
    },
    [userId, refreshLogs, notify]
  )

  // บันทึกจาก Workout Tracker (แคลอรีคำนวณใน WorkoutTracker แล้ว) ใส่ log ใหม่เข้า state ทันที
  // -> Calories Out / Net บนวงกลมหลักอัปเดตโดยไม่ต้องรอโหลดรายการใหม่ คืน boolean ว่าสำเร็จหรือไม่
  const handleSaveWorkout = useCallback(
    async (entry) => {
      if (!userId) {
        notify('error', { key: 'dashboard.feedback.notReady' })
        return false
      }
      try {
        const { is_volume_pr, is_1rm_pr, ...saved } = await createWorkoutLog({ user_id: userId, ...entry })
        setWorkoutLogs((prev) => [saved, ...prev])

        const parts = [{ key: 'workout.saved', params: { name: saved.exercise_name, kcal: Math.round(entry.calories_burned) } }]
        if (is_volume_pr) parts.push({ key: 'dashboard.feedback.volumePr', icon: '🏆' })
        if (is_1rm_pr) parts.push({ key: 'dashboard.feedback.oneRmPr', icon: '🏆' })
        if (entry.activity_type !== 'cardio') {
          parts.push({ key: 'dashboard.feedback.restStarted', params: { seconds: REST_DURATION } })
          setIsResting(true)
        }
        notify('success', ...parts)
        return true
      } catch (err) {
        console.error(err)
        notify('error', { key: 'dashboard.feedback.saveFailed' })
        return false
      }
    },
    [userId, notify]
  )

  // ---- แก้ไข / ลบ รายการที่บันทึกแล้ว ----
  const handleEditSave = useCallback(
    async (values) => {
      const { kind, log } = editing
      // แก้เซต/เวลา/ระยะทาง = คำนวณแคลอรีที่เผาผลาญใหม่ให้ตรงกับค่าที่แก้
      const payload =
        kind === 'workout'
          ? {
              ...values,
              calories_burned: calculateCaloriesBurned(
                logToActivity({ ...log, ...values, calories_burned: null }),
                user?.weight_kg
              ),
            }
          : values
      const updated = kind === 'workout' ? await updateWorkoutLog(log.id, payload) : await updateFoodLog(log.id, payload)
      const setLogs = kind === 'workout' ? setWorkoutLogs : setFoodLogs
      setLogs((prev) => prev.map((row) => (row.id === log.id ? updated : row)))
      setEditing(null)
      notify('success', { key: 'dashboard.feedback.updated', params: { name: nameOf(kind, updated) } })
    },
    [editing, notify, user?.weight_kg]
  )

  // ลบออกจากหน้าจอทันที (progress ring อัปเดตเลย) ถ้า server ลบไม่สำเร็จค่อยใส่กลับ
  const handleDelete = useCallback(
    async (kind, log) => {
      const setLogs = kind === 'workout' ? setWorkoutLogs : setFoodLogs
      setLogs((prev) => prev.filter((row) => row.id !== log.id))
      try {
        await (kind === 'workout' ? deleteWorkoutLog(log.id) : deleteFoodLog(log.id))
        notify('success', { key: 'dashboard.feedback.deleted', params: { name: nameOf(kind, log) } })
      } catch (err) {
        console.error(err)
        // 404 = ถูกลบไปแล้ว (เช่น จากอีกอุปกรณ์) ไม่ต้องใส่กลับ
        if (err.status !== 404) {
          setLogs((prev) =>
            [...prev, log].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          )
          notify('error', { key: 'dashboard.feedback.deleteFailed' })
        }
      }
    },
    [notify]
  )

  const closeEditor = useCallback(() => setEditing(null), [])

  // ---- Onboarding / Profile Settings ----
  // is_onboarded === false = ยังไม่เคยกรอกข้อมูลร่างกาย -> เปิด onboarding อัตโนมัติ (ปิดไม่ได้จนกว่าจะบันทึก)
  // undefined = ฐานข้อมูลยังไม่มีคอลัมน์ onboarding จึงไม่บังคับ (เปิดเองได้จาก Profile Settings)
  const needsOnboarding = user?.is_onboarded === false
  const openProfile = useCallback(() => setIsProfileOpen(true), [])
  const closeProfile = useCallback(() => setIsProfileOpen(false), [])
  // บันทึกน้ำหนักวันล่าสุดในแท็บสถิติ = server อัปเดต users.weight_kg แล้ว -> ใช้คำนวณแคลอรีที่เผาผลาญทันที
  const handleProfileWeight = useCallback((weightKg) => setUser((prev) => (prev ? { ...prev, weight_kg: weightKg } : prev)), [])
  const handleProfileSave = useCallback(
    async (values) => {
      const updated = await updateProfile(values)
      setUser(updated)
      setIsProfileOpen(false)
      notify('success', { key: 'profile.saved' })
    },
    [notify]
  )
  // callback คงที่ เพื่อให้ component ที่ห่อ React.memo ไม่ render ใหม่ตอน state อื่นของ Dashboard เปลี่ยน
  const openEditor = useCallback((kind, log) => setEditing({ kind, log }), [])

  const handleRestFinish = useCallback(() => {
    setIsResting(false)
    speak(t('dashboard.restOver'), i18n.resolvedLanguage)
  }, [t, i18n])

  // ผลรวมสารอาหารวันนี้ (ปัดทศนิยมกันผลบวกแบบ 52.599999)
  const totalsToday = useMemo(() => {
    const today = foodLogs.filter((log) => isToday(log.created_at))
    return {
      calories: Math.round(sumOf(today, 'calories')),
      protein: Math.round(sumOf(today, 'protein') * 10) / 10,
      carbs: Math.round(sumOf(today, 'carbs')),
      fat: Math.round(sumOf(today, 'fat')),
    }
  }, [foodLogs])

  // แคลอรีที่เผาผลาญวันนี้ (ประมาณจากจำนวนเซตและน้ำหนักตัว ดู utils/calories.js)
  const caloriesOutToday = useMemo(
    () => estimateWorkoutCalories(workoutLogs.filter((log) => isToday(log.created_at)), user?.weight_kg),
    [workoutLogs, user?.weight_kg]
  )

  // เซตที่ทำไปแล้ววันนี้ของแต่ละท่า (ชื่อตัวพิมพ์เล็ก -> จำนวนเซต)
  const setsDoneToday = useMemo(
    () => countSetsByExercise(workoutLogs.filter((log) => isToday(log.created_at))),
    [workoutLogs]
  )

  // ท่าที่เลือกไว้ครบเซตเป้าหมายแล้ว (จากการบันทึกครั้งนี้) -> เลื่อนไปท่าถัดไปที่ยังไม่ครบ
  // เทียบกับจำนวนเซตครั้งก่อน: แตะเลือกท่าที่ครบแล้วเพื่อบันทึกเซตเพิ่มได้ ไม่ถูกเลื่อนออกทันที
  const previousSetsRef = useRef(null)
  useEffect(() => {
    const exercise = routineExercises.find((item) => item.exercise_name === routineExercise)
    const done = exercise ? setsDoneToday.get(exercise.exercise_name.toLowerCase()) || 0 : 0
    const previous = previousSetsRef.current
    previousSetsRef.current = { name: routineExercise, done }
    if (!exercise || previous?.name !== routineExercise || done <= previous.done || done < exercise.sets) return

    const next = routineExercises.find((item) => (setsDoneToday.get(item.exercise_name.toLowerCase()) || 0) < item.sets)
    setSelectedExercise(next?.exercise_name ?? null)
  }, [setsDoneToday, routineExercise, routineExercises])


  return (
    <div className="relative min-h-screen bg-obsidian pb-28 md:pb-12">
      {/* แสงพื้นหลัง: radial-gradient คงที่ชั้นเดียว (แทน div ใหญ่ที่ blur 120px + อนิเมชันลอย
          ซึ่งบังคับ GPU คำนวณเบลอใหม่ทุกเฟรม) หน้าตาเกือบเหมือนเดิมแต่แทบไม่มีต้นทุน */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage: [
            'radial-gradient(38rem 30rem at 0% 0%, rgba(16,185,129,0.12), transparent 70%)',
            'radial-gradient(34rem 28rem at 100% 45%, rgba(6,182,212,0.07), transparent 70%)',
            'radial-gradient(32rem 26rem at 40% 100%, rgba(124,58,237,0.07), transparent 70%)',
            'radial-gradient(rgba(255,255,255,0.03) 1px, transparent 1px)',
          ].join(','),
          backgroundSize: 'auto, auto, auto, 24px 24px',
        }}
      />

      <Header
        userName={user?.name}
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={navigate}
        onOpenProfile={openProfile}
      />
      <Toast toast={toast} onClose={closeToast} />

      <main className="relative mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8">
        <DashboardPages
          activeTab={activeTab}
          user={user}
          routine={routine}
          isLoadingRoutine={isLoadingRoutine}
          setsDoneToday={setsDoneToday}
          routineExercise={routineExercise}
          selectExercise={selectExercise}
          goToPrograms={goToPrograms}
          loadRoutine={loadRoutine}
          notify={notify}
          isResting={isResting}
          totalsToday={totalsToday}
          caloriesOutToday={caloriesOutToday}
          workoutLogs={workoutLogs}
          foodLogs={foodLogs}
          isLoadingLogs={isLoadingLogs}
          handleSaveItems={handleSaveItems}
          handleSaveMeal={handleSaveMeal}
          handleSaveWorkout={handleSaveWorkout}
          handleProfileWeight={handleProfileWeight}
          handleRestFinish={handleRestFinish}
          openEditor={openEditor}
          handleDelete={handleDelete}
          openProfile={openProfile}
          coach={coach}
        />
      </main>

      <AnimatePresence>
        {editing && (
          <EditLogModal
            key={editing.log.id}
            kind={editing.kind}
            log={editing.log}
            onSave={handleEditSave}
            onClose={closeEditor}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {(needsOnboarding || isProfileOpen) && (
          <ProfileModal
            key="profile"
            user={user}
            mode={needsOnboarding ? 'onboarding' : 'edit'}
            onSave={handleProfileSave}
            onClose={closeProfile}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function AuthGate() {
  const { session, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-obsidian">
        <motion.div
          animate={{ scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <BrandMark className="h-14 w-14" />
        </motion.div>
      </div>
    )
  }

  return session ? <Dashboard /> : <AuthPage />
}

function App() {
  return (
    // เคารพการตั้งค่า "ลดการเคลื่อนไหว" ของระบบปฏิบัติการ
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </MotionConfig>
  )
}

export default App
