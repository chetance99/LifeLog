import { getSupabase } from '@/lib/supabase'
import type { Achievement, Badge, Goal } from '@/types/domain'
import { fetchAchievements } from './achievements'
import { fetchBadgeCatalog } from './badges'
import { fetchGoals } from './goals'
import type { TimelineEventRow } from './rows'

export interface MiniJournal {
  id: string
  title: string
  entryDate: string
}

export interface MiniEvent {
  id: string
  title: string
  eventDate: string
  eventKind: 'life_event' | 'milestone'
}

export interface InsightsData {
  achievements: Achievement[]
  goals: Goal[]
  journals: MiniJournal[]
  events: MiniEvent[]
  badges: Badge[]
}

export async function fetchInsightsData(): Promise<InsightsData> {
  const supabase = getSupabase()
  const [achievements, goals, badges, journalResult, eventResult] = await Promise.all([
    fetchAchievements(),
    fetchGoals(),
    fetchBadgeCatalog(),
    supabase
      .from('journal_entries')
      .select('id,title,entry_date')
      .order('entry_date', { ascending: false })
      .limit(600),
    supabase
      .from('timeline_events')
      .select('id,title,event_date,event_kind')
      .order('event_date', { ascending: false })
      .limit(600),
  ])

  if (journalResult.error) throw journalResult.error
  if (eventResult.error) throw eventResult.error

  return {
    achievements,
    goals,
    badges,
    journals: ((journalResult.data ?? []) as Array<{ id: string; title: string; entry_date: string }>).map((j) => ({
      id: j.id,
      title: j.title,
      entryDate: j.entry_date,
    })),
    events: ((eventResult.data ?? []) as Array<Pick<TimelineEventRow, 'id' | 'title' | 'event_date' | 'event_kind'>>).map((e) => ({
      id: e.id,
      title: e.title,
      eventDate: e.event_date,
      eventKind: e.event_kind,
    })),
  }
}
