import type { QueryClient } from '@tanstack/react-query'
import type { AchievementFilters } from '@/services/achievements'
import type { JournalFilters } from '@/services/journal'
import type { TimelineFilters } from '@/services/timeline'
import type { MediaFilters } from '@/services/vault'

export const qk = {
  profile: (userId: string) => ['profile', userId] as const,
  dashboard: ['dashboard'] as const,
  categories: ['categories'] as const,
  templates: ['templates'] as const,
  achievements: (filters: AchievementFilters = {}) => ['achievements', filters] as const,
  achievement: (id: string) => ['achievement', id] as const,
  badges: ['badges'] as const,
  journal: (filters: JournalFilters = {}) => ['journal', filters] as const,
  journalEntry: (id: string) => ['journal-entry', id] as const,
  tags: ['tags'] as const,
  goals: ['goals'] as const,
  goal: (id: string) => ['goal', id] as const,
  timeline: (filters: TimelineFilters = {}) => ['timeline', filters] as const,
  pinnedTimeline: ['timeline-pinned'] as const,
  timelineEvent: (id: string) => ['timeline-event', id] as const,
  vault: (filters: MediaFilters = {}) => ['vault', filters] as const,
  collections: ['collections'] as const,
  mediaLinks: (mediaId: string) => ['media-links', mediaId] as const,
  insights: ['insights'] as const,
  signedUrls: (bucket: string, paths: string[]) => ['signed-urls', bucket, paths] as const,
  timelineEventsAll: ['timeline-events-all'] as const,
  mediaByIds: (ids: string[]) => ['media-by-ids', ids] as const,
}

/** Broad invalidation after mutations that can affect badges, timeline and insights. */
export function invalidateContent(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const root = String(query.queryKey[0] ?? '')
      return (
        root === 'dashboard' ||
        root === 'achievements' ||
        root === 'achievement' ||
        root === 'badges' ||
        root === 'journal' ||
        root === 'journal-entry' ||
        root === 'tags' ||
        root === 'goals' ||
        root === 'goal' ||
        root === 'timeline' ||
        root === 'timeline-pinned' ||
        root === 'timeline-event' ||
        root === 'timeline-events-all' ||
        root === 'vault' ||
        root === 'media-links' ||
        root === 'media-by-ids' ||
        root === 'insights'
      )
    },
  })
}

export function invalidateProfile(queryClient: QueryClient, userId: string): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: qk.profile(userId) })
}
