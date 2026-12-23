import { format, subDays } from 'date-fns'
import { getSupabase } from '@/lib/supabase'
import type { DashboardData, Goal } from '@/types/domain'
import { fetchRecentAchievements } from './achievements'
import { fetchBadgeCatalog } from './badges'
import { fetchActiveGoals } from './goals'
import { fetchRecentJournal } from './journal'
import { fetchRecentMilestones } from './timeline'
import { mapGoal, type GoalRow } from './rows'

export async function fetchDashboardData(): Promise<DashboardData> {
  const supabase = getSupabase()
  const weekAgo = format(subDays(new Date(), 6), 'yyyy-MM-dd')

  const [
    achievementsCountResult,
    journalCountResult,
    goalsResult,
    weeklyAchievementsResult,
    weeklyJournalResult,
    recentAchievements,
    recentJournal,
    activeGoals,
    recentMilestones,
    badges,
  ] = await Promise.all([
    supabase.from('achievements').select('id', { count: 'exact', head: true }),
    supabase.from('journal_entries').select('id', { count: 'exact', head: true }),
    supabase.from('goals').select('*').order('created_at', { ascending: false }),
    supabase
      .from('achievements')
      .select('id', { count: 'exact', head: true })
      .gte('achieved_on', weekAgo),
    supabase
      .from('journal_entries')
      .select('id', { count: 'exact', head: true })
      .gte('entry_date', weekAgo),
    fetchRecentAchievements(4),
    fetchRecentJournal(3),
    fetchActiveGoals(4),
    fetchRecentMilestones(4),
    fetchBadgeCatalog(),
  ])

  if (achievementsCountResult.error) throw achievementsCountResult.error
  if (journalCountResult.error) throw journalCountResult.error
  if (goalsResult.error) throw goalsResult.error
  if (weeklyAchievementsResult.error) throw weeklyAchievementsResult.error
  if (weeklyJournalResult.error) throw weeklyJournalResult.error

  const allGoals: Goal[] = ((goalsResult.data ?? []) as GoalRow[]).map(mapGoal)
  const active = allGoals.filter((g) => g.status === 'active')

  // Due soon: overdue or due within the next 7 days.
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const dueGoals = active
    .filter((goal) => {
      if (!goal.targetDate) return false
      const [y, m, d] = goal.targetDate.split('-').map(Number)
      const target = new Date(y, m - 1, d)
      const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000)
      return diffDays <= 7
    })
    .sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? ''))
    .slice(0, 4)

  return {
    achievementsCount: achievementsCountResult.count ?? 0,
    activeGoalsCount: active.length,
    completedGoalsCount: allGoals.filter((g) => g.status === 'completed').length,
    journalCount: journalCountResult.count ?? 0,
    badgesCount: badges.filter((badge) => badge.earnedAt !== null).length,
    weeklyAchievementsCount: weeklyAchievementsResult.count ?? 0,
    weeklyJournalCount: weeklyJournalResult.count ?? 0,
    recentAchievements,
    recentJournal,
    activeGoals,
    recentMilestones,
    dueGoals,
  }
}
