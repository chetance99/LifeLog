import { useMemo } from 'react'
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'
import { MEDIA_BUCKET } from '@/lib/env'
import { qk } from '@/lib/queryKeys'
import { useAuth } from '@/features/auth/AuthProvider'
import { fetchAchievement, fetchAchievements, type AchievementFilters } from '@/services/achievements'
import { fetchBadgeCatalog } from '@/services/badges'
import { fetchCategories, fetchTemplates } from '@/services/categories'
import { fetchDashboardData } from '@/services/dashboard'
import { fetchGoal, fetchGoals } from '@/services/goals'
import { fetchInsightsData } from '@/services/insights'
import {
  fetchJournalEntries,
  fetchJournalEntry,
  fetchUserTags,
  type JournalFilters,
} from '@/services/journal'
import { createSignedUrls, fetchProfile } from '@/services/profile'
import {
  fetchMediaAssetsByIds,
  fetchPinnedTimeline,
  fetchTimelineEvent,
  fetchTimelinePage,
  type TimelineFilters,
} from '@/services/timeline'
import {
  fetchCollections,
  fetchMediaAssets,
  fetchMediaLinks,
  fetchAllTimelineEvents,
  type MediaFilters,
} from '@/services/vault'
import type { MediaAsset, Profile } from '@/types/domain'

export function useProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.profile(user?.id ?? 'none'),
    queryFn: () => fetchProfile(user!.id),
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })
}

export function useDashboard() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.dashboard,
    queryFn: fetchDashboardData,
    enabled: Boolean(user),
  })
}

export function useCategories() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.categories,
    queryFn: fetchCategories,
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
  })
}

export function useTemplates() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.templates,
    queryFn: fetchTemplates,
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
  })
}

export function useAchievements(filters: AchievementFilters = {}) {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.achievements(filters),
    queryFn: () => fetchAchievements(filters),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  })
}

export function useAchievement(id: string | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.achievement(id ?? 'none'),
    queryFn: () => fetchAchievement(id!),
    enabled: Boolean(user && id),
    retry: (count, error) => (error as { code?: string }).code !== 'NOT_FOUND' && count < 1,
  })
}

export function useBadges() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.badges,
    queryFn: fetchBadgeCatalog,
    enabled: Boolean(user),
  })
}

export function useJournalEntries(filters: JournalFilters = {}) {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.journal(filters),
    queryFn: () => fetchJournalEntries(filters),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  })
}

export function useJournalEntry(id: string | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.journalEntry(id ?? 'none'),
    queryFn: () => fetchJournalEntry(id!),
    enabled: Boolean(user && id),
    retry: (count, error) => (error as { code?: string }).code !== 'NOT_FOUND' && count < 1,
  })
}

export function useUserTags() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.tags,
    queryFn: fetchUserTags,
    enabled: Boolean(user),
  })
}

export function useGoals() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.goals,
    queryFn: fetchGoals,
    enabled: Boolean(user),
  })
}

export function useGoal(id: string | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.goal(id ?? 'none'),
    queryFn: () => fetchGoal(id!),
    enabled: Boolean(user && id),
    retry: (count, error) => (error as { code?: string }).code !== 'NOT_FOUND' && count < 1,
  })
}

export function useTimeline(filters: TimelineFilters = {}) {
  const { user } = useAuth()
  return useInfiniteQuery({
    queryKey: qk.timeline(filters),
    queryFn: ({ pageParam }) => fetchTimelinePage(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => (lastPage.hasMore ? pages.length : undefined),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  })
}

export function usePinnedTimeline() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.pinnedTimeline,
    queryFn: () => fetchPinnedTimeline(20),
    enabled: Boolean(user),
  })
}

export function useTimelineEvent(id: string | undefined, enabled = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.timelineEvent(id ?? 'none'),
    queryFn: () => fetchTimelineEvent(id!),
    enabled: Boolean(user && id && enabled),
    retry: (count, error) => (error as { code?: string }).code !== 'NOT_FOUND' && count < 1,
  })
}

export function useVaultMedia(filters: MediaFilters = {}) {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.vault(filters),
    queryFn: () => fetchMediaAssets(filters),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  })
}

export function useCollections() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.collections,
    queryFn: fetchCollections,
    enabled: Boolean(user),
    staleTime: 60_000,
  })
}

export function useMediaLinks(mediaId: string | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.mediaLinks(mediaId ?? 'none'),
    queryFn: () => fetchMediaLinks(mediaId!),
    enabled: Boolean(user && mediaId),
  })
}

export function useAllTimelineEvents() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.timelineEventsAll,
    queryFn: fetchAllTimelineEvents,
    enabled: Boolean(user),
  })
}

export function useInsights() {
  const { user } = useAuth()
  return useQuery({
    queryKey: qk.insights,
    queryFn: fetchInsightsData,
    enabled: Boolean(user),
  })
}

/** Batch-loads media metadata for a set of IDs (for covers in lists and timelines). */
export function useMediaByIds(ids: Array<string | null | undefined>) {
  const clean = useMemo(
    () => [...new Set(ids.filter((id): id is string => Boolean(id)))].sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids.join('|')],
  )
  const query = useQuery({
    queryKey: qk.mediaByIds(clean),
    queryFn: () => fetchMediaAssetsByIds(clean),
    enabled: clean.length > 0,
    staleTime: 2 * 60 * 1000,
  })

  const mediaMap = useMemo(() => {
    const map = new Map<string, MediaAsset>()
    for (const asset of query.data ?? []) map.set(asset.id, asset)
    return map
  }, [query.data])

  return { ...query, mediaMap }
}

/** Resolves private storage paths to short-lived signed URLs. */
export function useSignedUrlMap(
  paths: Array<string | null | undefined>,
  bucket: string = MEDIA_BUCKET,
) {
  const clean = useMemo(
    () => [...new Set(paths.filter((p): p is string => Boolean(p)))].sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paths.join('|'), bucket],
  )
  const query = useQuery({
    queryKey: qk.signedUrls(bucket, clean),
    queryFn: () => createSignedUrls(clean, bucket),
    enabled: clean.length > 0,
    staleTime: 10 * 60 * 1000,
    gcTime: 60 * 1000,
    retry: 1,
  })
  return { ...query, urlMap: query.data ?? ({} as Record<string, string>) }
}

export interface ResolvedMedia {
  asset: MediaAsset
  url: string | null
}

/** Resolves cover IDs straight to asset metadata + signed URL. */
export function useResolvedMediaByIds(ids: Array<string | null | undefined>) {
  const media = useMediaByIds(ids)
  const paths = useMemo(
    () => (media.data ?? []).map((asset) => asset.storagePath),
    [media.data],
  )
  const signed = useSignedUrlMap(paths)
  const byId = useMemo(() => {
    const map = new Map<string, ResolvedMedia>()
    for (const asset of media.data ?? []) {
      map.set(asset.id, { asset, url: signed.urlMap[asset.storagePath] ?? null })
    }
    return map
  }, [media.data, signed.urlMap])
  return {
    byId,
    isLoading: media.isLoading || (paths.length > 0 && signed.isLoading),
    isError: media.isError || signed.isError,
  }
}

export function profileDisplayName(profile: Profile | undefined, fallback?: string | null): string {
  return profile?.displayName?.trim() || fallback?.split('@')[0] || 'Friend'
}
