import { describe, expect, it } from 'vitest'
import type { Badge, Category } from '@/types/domain'
import {
  buildCategoryBreakdown,
  buildEventSummary,
  buildMonthlySeries,
  buildYearlyAchievementSeries,
  computeJournalStats,
  summarizeBadges,
  summarizeGoals,
} from './insights-utils'

const NOW = new Date(2026, 5, 15, 10, 30) // 15 June 2026, local time

function badge(partial: Partial<Badge> & { id: string }): Badge {
  return {
    userId: null,
    code: null,
    name: partial.id,
    description: '',
    icon: 'award',
    color: 'teal',
    metric: 'achievements_total',
    threshold: 1,
    isSystem: true,
    earnedAt: null,
    currentValue: 0,
    ...partial,
  }
}

function category(id: string, name: string, color: string): Category {
  return {
    id,
    userId: null,
    name,
    color,
    icon: 'star',
    metricKey: null,
    isSystem: true,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

describe('buildMonthlySeries', () => {
  it('creates one bucket per month ending with the current month', () => {
    const series = buildMonthlySeries(
      ['2026-06-01', '2026-06-20', '2026-05-31', '2025-07-04', '2024-01-01', null, undefined, 'nope'],
      NOW,
    )
    expect(series).toHaveLength(12)
    expect(series[0]).toMatchObject({ key: '2025-07', label: 'Jul', count: 1 })
    expect(series[10]).toMatchObject({ key: '2026-05', label: 'May', count: 1 })
    expect(series[11]).toMatchObject({ key: '2026-06', label: 'Jun', count: 2 })
    // Dates outside the window are ignored.
    expect(series.reduce((sum, point) => sum + point.count, 0)).toBe(4)
  })

  it('honours a custom month count and handles empty input', () => {
    const series = buildMonthlySeries([], NOW, 3)
    expect(series.map((point) => point.key)).toEqual(['2026-04', '2026-05', '2026-06'])
    expect(series.every((point) => point.count === 0)).toBe(true)
  })
})

describe('buildYearlyAchievementSeries', () => {
  it('fills every year from the earliest recent achievement through this year', () => {
    const series = buildYearlyAchievementSeries(
      [
        { achievedOn: '2024-03-01' },
        { achievedOn: '2024-09-12' },
        { achievedOn: '2021-01-05' },
        { achievedOn: '2026-02-02' },
        { achievedOn: '2022-07-07' },
      ],
      NOW,
    )
    expect(series).toEqual([
      { year: '2021', count: 1 },
      { year: '2022', count: 1 },
      { year: '2023', count: 0 },
      { year: '2024', count: 2 },
      { year: '2025', count: 0 },
      { year: '2026', count: 1 },
    ])
  })

  it('caps the window at ten years and defaults to the last five years', () => {
    const old = buildYearlyAchievementSeries([{ achievedOn: '2005-05-05' }, { achievedOn: '2026-01-01' }], NOW)
    expect(old.map((point) => point.year)).toEqual([
      '2017',
      '2018',
      '2019',
      '2020',
      '2021',
      '2022',
      '2023',
      '2024',
      '2025',
      '2026',
    ])
    expect(old[0].count).toBe(0)
    expect(old[old.length - 1].count).toBe(1)

    const empty = buildYearlyAchievementSeries([], NOW)
    expect(empty.map((point) => point.year)).toEqual(['2022', '2023', '2024', '2025', '2026'])
    expect(empty.every((point) => point.count === 0)).toBe(true)
  })
})

describe('buildCategoryBreakdown', () => {
  it('groups achievements by category, sorts by count, then name', () => {
    const career = category('cat-career', 'Career', '#123456')
    const learning = category('cat-learning', 'Learning', '#abcdef')
    const points = buildCategoryBreakdown([
      { categoryId: 'cat-career', category: career },
      { categoryId: 'cat-learning', category: learning },
      { categoryId: 'cat-career', category: career },
      { categoryId: '', category: undefined },
    ])

    expect(points.map((point) => [point.name, point.value, point.percent])).toEqual([
      ['Career', 2, 50],
      ['Learning', 1, 25],
      ['Uncategorised', 1, 25],
    ])
    expect(points[0].color).toBe('#123456')
    expect(points[2].color).toBeNull()
  })

  it('returns an empty list when there are no achievements', () => {
    expect(buildCategoryBreakdown([])).toEqual([])
  })
})

describe('summarizeGoals', () => {
  it('counts each status and computes completion over non-archived goals', () => {
    const summary = summarizeGoals([
      { status: 'completed' },
      { status: 'completed' },
      { status: 'active' },
      { status: 'archived' },
    ])
    expect(summary).toEqual({ completed: 2, active: 1, archived: 1, total: 4, completionRate: 67 })
  })

  it('handles no goals or only archived goals', () => {
    expect(summarizeGoals([])).toEqual({ completed: 0, active: 0, archived: 0, total: 0, completionRate: 0 })
    expect(summarizeGoals([{ status: 'archived' }]).completionRate).toBe(0)
  })
})

describe('computeJournalStats', () => {
  it('computes streaks, active days and recent activity', () => {
    const stats = computeJournalStats(
      [
        { entryDate: '2026-06-15' },
        { entryDate: '2026-06-15' },
        { entryDate: '2026-06-14' },
        { entryDate: '2026-06-13' },
        { entryDate: '2026-06-10' },
        { entryDate: '2026-05-20' },
        { entryDate: '2026-05-01' },
        { entryDate: '2025-06-01' },
      ],
      NOW,
    )
    expect(stats).toEqual({
      total: 8,
      thisMonth: 4,
      last30Days: 6,
      currentStreak: 3,
      longestStreak: 3,
      activeDays: 7,
    })
  })

  it('keeps the current streak alive when today has not been written yet', () => {
    const stats = computeJournalStats(
      [{ entryDate: '2026-06-14' }, { entryDate: '2026-06-13' }, { entryDate: '2026-06-12' }],
      NOW,
    )
    expect(stats.currentStreak).toBe(3)
    expect(stats.longestStreak).toBe(3)
  })

  it('reports no current streak when both today and yesterday are missing', () => {
    const stats = computeJournalStats(
      [{ entryDate: '2026-06-13' }, { entryDate: '2026-06-12' }, { entryDate: '2026-06-01' }],
      NOW,
    )
    expect(stats.currentStreak).toBe(0)
    expect(stats.longestStreak).toBe(2)
  })

  it('tracks the longest historical streak independently of the current one', () => {
    const stats = computeJournalStats(
      [
        { entryDate: '2026-05-01' },
        { entryDate: '2026-05-02' },
        { entryDate: '2026-05-03' },
        { entryDate: '2026-05-04' },
        { entryDate: '2026-06-15' },
      ],
      NOW,
    )
    expect(stats.currentStreak).toBe(1)
    expect(stats.longestStreak).toBe(4)
    expect(stats.activeDays).toBe(5)
  })

  it('returns zeroes for an empty journal and ignores invalid dates', () => {
    expect(computeJournalStats([], NOW)).toEqual({
      total: 0,
      thisMonth: 0,
      last30Days: 0,
      currentStreak: 0,
      longestStreak: 0,
      activeDays: 0,
    })
    expect(computeJournalStats([{ entryDate: 'not-a-date' }], NOW).activeDays).toBe(0)
  })
})

describe('buildEventSummary', () => {
  it('totals milestones and life events and buckets them by year', () => {
    const summary = buildEventSummary(
      [
        { eventDate: '2026-02-01', eventKind: 'milestone' },
        { eventDate: '2026-03-01', eventKind: 'life_event' },
        { eventDate: '2025-11-11', eventKind: 'life_event' },
        { eventDate: '2025-01-01', eventKind: 'milestone' },
      ],
      NOW,
    )
    expect(summary.total).toBe(4)
    expect(summary.milestones).toBe(2)
    expect(summary.lifeEvents).toBe(2)
    expect(summary.yearly.map((point) => point.year)).toEqual(['2022', '2023', '2024', '2025', '2026'])
    expect(summary.yearly.find((point) => point.year === '2025')).toEqual({
      year: '2025',
      milestones: 1,
      lifeEvents: 1,
    })
    expect(summary.yearly.find((point) => point.year === '2026')).toEqual({
      year: '2026',
      milestones: 1,
      lifeEvents: 1,
    })
    expect(summary.yearly.find((point) => point.year === '2022')).toEqual({
      year: '2022',
      milestones: 0,
      lifeEvents: 0,
    })
  })

  it('handles an empty timeline', () => {
    const summary = buildEventSummary([], NOW)
    expect(summary).toMatchObject({ total: 0, milestones: 0, lifeEvents: 0 })
    expect(summary.yearly).toHaveLength(5)
  })
})

describe('summarizeBadges', () => {
  it('separates earned badges from in-progress ones and orders progress', () => {
    const summary = summarizeBadges([
      badge({ id: 'Earned one', earnedAt: '2026-01-01T00:00:00.000Z', currentValue: 1, threshold: 1 }),
      badge({ id: 'Earned two', earnedAt: '2026-02-01T00:00:00.000Z', currentValue: 5, threshold: 3 }),
      badge({ id: 'Done?', currentValue: 3, threshold: 3 }),
      badge({ id: 'Edge', currentValue: 1, threshold: 0 }),
      badge({ id: 'Almost', currentValue: 2, threshold: 4 }),
      badge({ id: 'Starting', currentValue: 1, threshold: 8 }),
      badge({ id: 'Zero', currentValue: 0, threshold: 5 }),
      badge({ id: 'Negative', currentValue: -3, threshold: 5 }),
    ])

    expect(summary.earned).toBe(2)
    expect(summary.total).toBe(8)
    expect(summary.inProgress.map((item) => [item.name, item.current, item.threshold, item.percent])).toEqual([
      ['Done?', 3, 3, 100],
      ['Edge', 1, 1, 100],
      ['Almost', 2, 4, 50],
      ['Starting', 1, 8, 13],
    ])
    expect(summary.inProgress.every((item) => item.earned === false)).toBe(true)
  })

  it('never reports more than 100 percent and tolerates an empty list', () => {
    const summary = summarizeBadges([badge({ id: 'Over', currentValue: 9, threshold: 4 })])
    expect(summary.inProgress[0].percent).toBe(100)
    expect(summarizeBadges([])).toEqual({ earned: 0, total: 0, inProgress: [] })
  })
})
