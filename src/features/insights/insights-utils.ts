import { differenceInCalendarDays, format, isValid, parseISO, startOfMonth, subDays, subMonths } from 'date-fns'
import type { Achievement, Badge, Goal } from '@/types/domain'
import type { MiniEvent, MiniJournal } from '@/services/insights'

export interface MonthPoint {
  key: string
  label: string
  count: number
}

export interface YearPoint {
  year: string
  count: number
}

export interface CategoryPoint {
  id: string
  name: string
  color: string | null
  value: number
  percent: number
}

export interface GoalSummary {
  completed: number
  active: number
  archived: number
  total: number
  /** Completed share of goals that are not archived. */
  completionRate: number
}

export interface JournalStats {
  total: number
  thisMonth: number
  last30Days: number
  currentStreak: number
  longestStreak: number
  activeDays: number
}

export interface EventYearPoint {
  year: string
  milestones: number
  lifeEvents: number
}

export interface EventSummary {
  total: number
  milestones: number
  lifeEvents: number
  yearly: EventYearPoint[]
}

export interface BadgeProgressPoint {
  id: string
  name: string
  color: string
  icon: string
  current: number
  threshold: number
  percent: number
  earned: boolean
}

export interface BadgeSummary {
  earned: number
  total: number
  inProgress: BadgeProgressPoint[]
}

function parseDateOnly(value: string | null | undefined): Date | null {
  if (!value) return null
  const parsed = parseISO(value)
  return isValid(parsed) ? parsed : null
}

export function buildMonthlySeries(
  dates: Array<string | null | undefined>,
  now: Date = new Date(),
  months = 12,
): MonthPoint[] {
  const count = Math.max(1, months)
  const buckets = new Map<string, number>()
  const points: MonthPoint[] = []

  for (let i = count - 1; i >= 0; i -= 1) {
    const month = startOfMonth(subMonths(now, i))
    const key = format(month, 'yyyy-MM')
    buckets.set(key, 0)
    points.push({ key, label: format(month, 'MMM'), count: 0 })
  }

  for (const value of dates) {
    const parsed = parseDateOnly(value)
    if (!parsed) continue
    const key = format(parsed, 'yyyy-MM')
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1)
  }

  for (const point of points) point.count = buckets.get(point.key) ?? 0
  return points
}

export function buildYearlyAchievementSeries(
  achievements: Array<Pick<Achievement, 'achievedOn'>>,
  now: Date = new Date(),
): YearPoint[] {
  const currentYear = now.getFullYear()
  const years = achievements
    .map((item) => Number(item.achievedOn.slice(0, 4)))
    .filter((year) => Number.isInteger(year) && year > 1900 && year <= currentYear + 1)
  const earliest = years.length > 0 ? Math.min(...years) : currentYear
  const start = Math.max(Math.min(earliest, currentYear - 4), currentYear - 9)

  const counts = new Map<number, number>()
  for (const item of achievements) {
    const year = Number(item.achievedOn.slice(0, 4))
    if (!Number.isInteger(year)) continue
    counts.set(year, (counts.get(year) ?? 0) + 1)
  }

  const series: YearPoint[] = []
  for (let year = start; year <= currentYear; year += 1) {
    series.push({ year: String(year), count: counts.get(year) ?? 0 })
  }
  return series
}

export function buildCategoryBreakdown(
  achievements: Array<Pick<Achievement, 'categoryId' | 'category'>>,
): CategoryPoint[] {
  const map = new Map<string, { id: string; name: string; color: string | null; value: number }>()
  for (const achievement of achievements) {
    const id = achievement.categoryId || achievement.category?.id || 'uncategorised'
    const existing = map.get(id)
    if (existing) {
      existing.value += 1
    } else {
      map.set(id, {
        id,
        name: achievement.category?.name ?? 'Uncategorised',
        color: achievement.category?.color ?? null,
        value: 1,
      })
    }
  }
  const total = achievements.length
  return [...map.values()]
    .map((item) => ({
      ...item,
      percent: total > 0 ? Math.round((item.value / total) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
}

export function summarizeGoals(goals: Array<Pick<Goal, 'status'>>): GoalSummary {
  let completed = 0
  let active = 0
  let archived = 0
  for (const goal of goals) {
    if (goal.status === 'completed') completed += 1
    else if (goal.status === 'archived') archived += 1
    else active += 1
  }
  const considered = completed + active
  return {
    completed,
    active,
    archived,
    total: goals.length,
    completionRate: considered > 0 ? Math.round((completed / considered) * 100) : 0,
  }
}

export function computeJournalStats(
  journals: Array<Pick<MiniJournal, 'entryDate'>>,
  now: Date = new Date(),
): JournalStats {
  const uniqueDates = new Set<string>()
  for (const journal of journals) {
    const parsed = parseDateOnly(journal.entryDate)
    if (parsed) uniqueDates.add(format(parsed, 'yyyy-MM-dd'))
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const monthPrefix = format(today, 'yyyy-MM')
  const thirtyDaysAgo = subDays(today, 29)

  let thisMonth = 0
  let last30Days = 0
  for (const date of uniqueDates) {
    if (date.startsWith(monthPrefix)) thisMonth += 1
  }
  for (const journal of journals) {
    const parsed = parseDateOnly(journal.entryDate)
    if (!parsed) continue
    const day = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
    const diff = differenceInCalendarDays(today, day)
    if (diff >= 0 && diff <= 29 && day >= thirtyDaysAgo) last30Days += 1
  }

  // Current streak: count back from today, or from yesterday if today is not written yet.
  let currentStreak = 0
  let cursor = today
  if (!uniqueDates.has(format(today, 'yyyy-MM-dd'))) {
    const yesterday = subDays(today, 1)
    if (!uniqueDates.has(format(yesterday, 'yyyy-MM-dd'))) {
      cursor = yesterday
      currentStreak = 0
    } else {
      cursor = yesterday
    }
  }
  if (uniqueDates.has(format(cursor, 'yyyy-MM-dd'))) {
    let probe = cursor
    while (uniqueDates.has(format(probe, 'yyyy-MM-dd'))) {
      currentStreak += 1
      probe = subDays(probe, 1)
      if (currentStreak > 10_000) break
    }
  }

  // Longest streak across all recorded days.
  const sorted = [...uniqueDates].sort()
  let longestStreak = 0
  let run = 0
  let previous: Date | null = null
  for (const date of sorted) {
    const parsed = parseDateOnly(date)
    if (!parsed) continue
    if (previous && differenceInCalendarDays(parsed, previous) === 1) {
      run += 1
    } else {
      run = 1
    }
    if (run > longestStreak) longestStreak = run
    previous = parsed
  }

  return {
    total: journals.length,
    thisMonth,
    last30Days,
    currentStreak,
    longestStreak,
    activeDays: uniqueDates.size,
  }
}

export function buildEventSummary(
  events: Array<Pick<MiniEvent, 'eventDate' | 'eventKind'>>,
  now: Date = new Date(),
): EventSummary {
  const currentYear = now.getFullYear()
  const years = events
    .map((event) => Number(event.eventDate.slice(0, 4)))
    .filter((year) => Number.isInteger(year) && year > 1900 && year <= currentYear + 1)
  const earliest = years.length > 0 ? Math.min(...years) : currentYear
  const start = Math.max(Math.min(earliest, currentYear - 4), currentYear - 9)

  const buckets = new Map<number, { milestones: number; lifeEvents: number }>()
  let milestones = 0
  let lifeEvents = 0
  for (const event of events) {
    const year = Number(event.eventDate.slice(0, 4))
    if (Number.isInteger(year)) {
      const bucket = buckets.get(year) ?? { milestones: 0, lifeEvents: 0 }
      if (event.eventKind === 'milestone') bucket.milestones += 1
      else bucket.lifeEvents += 1
      buckets.set(year, bucket)
    }
    if (event.eventKind === 'milestone') milestones += 1
    else lifeEvents += 1
  }

  const yearly: EventYearPoint[] = []
  for (let year = start; year <= currentYear; year += 1) {
    const bucket = buckets.get(year) ?? { milestones: 0, lifeEvents: 0 }
    yearly.push({ year: String(year), milestones: bucket.milestones, lifeEvents: bucket.lifeEvents })
  }

  return { total: events.length, milestones, lifeEvents, yearly }
}

export function summarizeBadges(badges: Badge[]): BadgeSummary {
  const earned = badges.filter((badge) => Boolean(badge.earnedAt)).length
  const inProgress = badges
    .filter((badge) => !badge.earnedAt)
    .map<BadgeProgressPoint>((badge) => {
      const threshold = Math.max(1, badge.threshold)
      const current = Math.max(0, badge.currentValue)
      return {
        id: badge.id,
        name: badge.name,
        color: badge.color,
        icon: badge.icon,
        current,
        threshold,
        percent: Math.min(100, Math.round((current / threshold) * 100)),
        earned: false,
      }
    })
    .filter((badge) => badge.current > 0)
    .sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name))

  return { earned, total: badges.length, inProgress }
}
