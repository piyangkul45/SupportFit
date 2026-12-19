// ทดสอบบัญชี Demo (ไม่แตะฐานข้อมูลจริง)
// รัน: npm test
const { test, describe, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { DEMO_EMAIL, SEED_DAYS, isDemoLoginEnabled, ensureDemoUser, seedDemoData } = require('../demo/account')

// เก็บแถวที่ insert/upsert ไว้ใน tables และตอบ select จาก food_logs
function fakeSupabase(tables = {}) {
  const rowsOf = (table) => (tables[table] ??= [])
  return {
    tables,
    from(table) {
      return {
        select() {
          return {
            eq: (column, value) => ({
              gte: async () => ({ data: rowsOf(table).filter((row) => row[column] === value), error: null }),
              maybeSingle: async () => ({ data: rowsOf(table).find((row) => row[column] === value) ?? null, error: null }),
            }),
          }
        },
        async insert(rows) {
          rowsOf(table).push(...rows)
          return { error: null }
        },
        async upsert(rows) {
          rowsOf(table).push(...rows)
          return { error: null }
        },
      }
    },
  }
}

const NOW = Date.parse('2026-11-02T12:00:00Z')

describe('feature flags', () => {
  const saved = { ...process.env }
  afterEach(() => {
    process.env = { ...saved }
  })

  test('demo login is on by default and off only with "false"', () => {
    delete process.env.DEMO_LOGIN_ENABLED
    assert.equal(isDemoLoginEnabled(), true)
    process.env.DEMO_LOGIN_ENABLED = 'false'
    assert.equal(isDemoLoginEnabled(), false)
  })
})

describe('demo user', () => {
  test('creates one verified, onboarded user with an unknown password, then reuses it', async () => {
    const db = fakeSupabase()
    db.from = ((from) => (table) => ({
      ...from(table),
      insert: (row) => ({
        select: () => ({
          single: async () => {
            const created = { id: 'demo', ...row }
            db.tables.users.push(created)
            return { data: created, error: null }
          },
        }),
      }),
    }))(db.from)
    db.tables.users = []
    const hashes = []
    const hash = async (password) => {
      hashes.push(password)
      return 'hashed'
    }
    const first = await ensureDemoUser(db, hash)
    assert.equal(first.email, DEMO_EMAIL)
    assert.equal(first.is_verified, true)
    assert.equal(first.is_onboarded, true)
    assert.ok(hashes[0].length >= 64)
    await ensureDemoUser(db, hash)
    assert.equal(db.tables.users.length, 1)
    assert.equal(hashes.length, 1)
  })
})

describe('seedDemoData', () => {
  test('fills every day with food, weight and workouts, never in the future', async () => {
    const db = fakeSupabase()
    assert.deepEqual(await seedDemoData(db, 'u', NOW), { days: SEED_DAYS })
    const { food_logs, workout_logs, weight_logs } = db.tables
    assert.equal(weight_logs.length, SEED_DAYS)
    assert.ok(food_logs.length >= SEED_DAYS)
    assert.ok(workout_logs.length > 0)
    for (const row of [...food_logs, ...workout_logs]) {
      assert.equal(row.user_id, 'u')
      assert.ok(Date.parse(row.created_at) <= NOW)
    }
    assert.ok(food_logs.some((row) => row.created_at.startsWith('2026-11-02')))
  })

  test('calories and macros are whole numbers (database integer columns)', async () => {
    const db = fakeSupabase()
    await seedDemoData(db, 'u', NOW)
    for (const row of db.tables.food_logs) {
      for (const field of ['calories', 'protein', 'carbs', 'fat']) assert.ok(Number.isInteger(row[field]), field)
    }
  })

  test('workouts progress over time for the progress chart', async () => {
    const db = fakeSupabase()
    await seedDemoData(db, 'u', NOW)
    const squats = db.tables.workout_logs.filter((row) => row.exercise_name === 'Squat').sort((a, b) => a.created_at.localeCompare(b.created_at))
    assert.ok(squats.length >= 2)
    assert.ok(squats.at(-1).weight_kg > squats[0].weight_kg)
  })

  test('a second press the same day adds nothing; the next day adds one day', async () => {
    const db = fakeSupabase()
    await seedDemoData(db, 'u', NOW)
    const foods = db.tables.food_logs.length
    assert.deepEqual(await seedDemoData(db, 'u', NOW), { days: 0 })
    assert.equal(db.tables.food_logs.length, foods)
    assert.deepEqual(await seedDemoData(db, 'u', NOW + 24 * 60 * 60 * 1000), { days: 1 })
  })
})

describe('errors', () => {
  const { isUnreachableError, formatDbError } = require('../demo/account')

  // แถว demo ถูกสร้างโดยอีก request ระหว่าง select กับ insert -> insert ชน unique แล้วต้องใช้แถวนั้น
  test('ensureDemoUser reuses the row created by a concurrent request', async () => {
    const row = { id: 7, email: DEMO_EMAIL, is_verified: true }
    let selects = 0
    const db = {
      from: () => ({
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: selects++ === 0 ? null : row, error: null }) }),
        }),
        insert: () => ({
          select: () => ({
            single: async () => ({ data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } }),
          }),
        }),
      }),
    }
    assert.deepEqual(await ensureDemoUser(db, async () => 'hashed'), row)
  })

  test('ensureDemoUser rethrows other insert errors', async () => {
    const db = {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { code: '42703', message: 'column x does not exist' } }) }) }),
      }),
    }
    await assert.rejects(ensureDemoUser(db, async () => 'hashed'), { code: '42703' })
  })

  test('recognises an unreachable database (paused/deleted Supabase project)', () => {
    const dns = { message: 'TypeError: fetch failed', details: 'Caused by: Error: getaddrinfo ENOTFOUND abc.supabase.co' }
    assert.equal(isUnreachableError(dns), true)
    assert.equal(isUnreachableError({ code: '42703', message: 'column users.email does not exist' }), false)
    assert.equal(isUnreachableError(null), false)
  })

  test('formats PostgREST errors on one line for the logs', () => {
    const line = formatDbError({ code: '42703', message: 'column x does not exist', details: 'a\nb', hint: 'add it' })
    assert.equal(line, 'code=42703 | column x does not exist | details=a / b | hint=add it')
  })
})
