import { getSupabase, getErrorMessage, PartialSaveError } from '@/lib/supabase'
import type { MediaAsset, TimelineEvent, TimelineItem, TimelineItemType } from '@/types/domain'
import {
  mapMedia,
  mapTimelineEvent,
  mapTimelineItem,
  type MediaRow,
  type TimelineEventRow,
  type TimelineItemRow,
} from './rows'
import { syncEntityMedia, uploadMediaFile } from './profile'

export interface TimelineFilters {
  itemType?: 'all' | TimelineItemType
  categoryId?: string
  search?: string
  pinnedOnly?: boolean
}

export interface TimelinePage {
  items: TimelineItem[]
  total: number
  hasMore: boolean
}

export async function fetchTimelinePage(
  filters: TimelineFilters = {},
  page = 0,
  pageSize = 30,
): Promise<TimelinePage> {
  const supabase = getSupabase()
  let query = supabase
    .from('timeline_items')
    .select('*', { count: 'exact' })
    .order('event_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (filters.itemType && filters.itemType !== 'all') query = query.eq('item_type', filters.itemType)
  if (filters.categoryId) query = query.eq('category_id', filters.categoryId)
  if (filters.pinnedOnly) query = query.eq('is_pinned', true)

  const term = (filters.search ?? '').trim().replace(/[,()]/g, ' ').replace(/%/g, '').slice(0, 80)
  if (term) query = query.or(`title.ilike.%${term}%,body_text.ilike.%${term}%`)

  const from = page * pageSize
  const to = from + pageSize - 1
  const { data, error, count } = await query.range(from, to)
  if (error) throw error
  const total = count ?? 0
  const items = ((data ?? []) as TimelineItemRow[]).map(mapTimelineItem)
  return { items, total, hasMore: from + items.length < total }
}

export async function fetchPinnedTimeline(limit = 20): Promise<TimelineItem[]> {
  const { data, error } = await getSupabase()
    .from('timeline_items')
    .select('*')
    .eq('is_pinned', true)
    .order('event_date', { ascending: false })
    .limit(limit)
  if (error) throw error
  return ((data ?? []) as TimelineItemRow[]).map(mapTimelineItem)
}

const EVENT_SELECT = `
  *,
  media:timeline_event_media(sort_order, media:media_assets(*))
`

interface EventJoinRow extends TimelineEventRow {
  media?: Array<{ sort_order: number; media: MediaRow | null }> | null
}

function mapEventWithMedia(row: EventJoinRow): TimelineEvent {
  const event = mapTimelineEvent(row)
  event.media = (row.media ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((link) => (link.media ? mapMedia(link.media) : null))
    .filter((m): m is NonNullable<typeof m> => m !== null)
  return event
}

export async function fetchTimelineEvent(id: string): Promise<TimelineEvent> {
  const { data, error } = await getSupabase().from('timeline_events').select(EVENT_SELECT).eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) {
    const notFound = new Error('Timeline event not found.') as Error & { code?: string }
    notFound.code = 'NOT_FOUND'
    throw notFound
  }
  return mapEventWithMedia(data as unknown as EventJoinRow)
}

export async function fetchRecentMilestones(limit = 4): Promise<TimelineEvent[]> {
  const { data, error } = await getSupabase()
    .from('timeline_events')
    .select(EVENT_SELECT)
    .eq('event_kind', 'milestone')
    .order('event_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return ((data ?? []) as unknown as EventJoinRow[]).map(mapEventWithMedia)
}

export interface TimelineEventValues {
  title: string
  description: string
  eventDate: string
  eventKind: 'life_event' | 'milestone'
}

export interface SaveTimelineEventArgs {
  userId: string
  id?: string
  values: TimelineEventValues
  mediaIds: string[]
  coverMediaId: string | null
  newFiles: File[]
}

export async function saveTimelineEventWithMedia(
  args: SaveTimelineEventArgs,
): Promise<{ id: string }> {
  const supabase = getSupabase()
  let id = args.id

  if (id) {
    const { error } = await supabase
      .from('timeline_events')
      .update({
        title: args.values.title.trim(),
        description: args.values.description.trim(),
        event_date: args.values.eventDate,
        event_kind: args.values.eventKind,
        cover_media_id: null,
      })
      .eq('id', id)
    if (error) throw error
  } else {
    const { data, error } = await supabase
      .from('timeline_events')
      .insert({
        user_id: args.userId,
        title: args.values.title.trim(),
        description: args.values.description.trim(),
        event_date: args.values.eventDate,
        event_kind: args.values.eventKind,
        cover_media_id: null,
      })
      .select('id')
      .single()
    if (error) throw error
    id = data.id as string
  }

  let cover = args.coverMediaId
  const uploadedIds: string[] = []
  let uploadError: unknown = null

  for (const file of args.newFiles) {
    try {
      const asset = await uploadMediaFile(args.userId, file)
      uploadedIds.push(asset.id)
      if (!cover && asset.kind === 'image') cover = asset.id
    } catch (error) {
      uploadError = error
      break
    }
  }

  try {
    await syncEntityMedia('timeline_event', id, args.userId, [...args.mediaIds, ...uploadedIds], cover)
  } catch (error) {
    throw new PartialSaveError(id, `The event was saved, but its photos could not be updated: ${getErrorMessage(error)}`)
  }

  if (uploadError) {
    throw new PartialSaveError(id, `The event was saved, but some photos could not be uploaded: ${getErrorMessage(uploadError)}`)
  }

  return { id }
}

export async function deleteTimelineEvent(id: string): Promise<void> {
  const { error } = await getSupabase().from('timeline_events').delete().eq('id', id)
  if (error) throw error
}

export async function setTimelineItemPinned(
  itemType: TimelineItemType,
  id: string,
  pinned: boolean,
): Promise<void> {
  const table = itemType === 'achievement' ? 'achievements' : itemType === 'journal' ? 'journal_entries' : 'timeline_events'
  const { error } = await getSupabase()
    .from(table)
    .update({ is_pinned: pinned, pinned_at: pinned ? new Date().toISOString() : null })
    .eq('id', id)
  if (error) throw error
}

export async function fetchMediaAssetsByIds(ids: string[]): Promise<MediaAsset[]> {
  const unique = [...new Set(ids.filter(Boolean))]
  if (unique.length === 0) return []
  const { data, error } = await getSupabase().from('media_assets').select('*').in('id', unique)
  if (error) throw error
  return ((data ?? []) as MediaRow[]).map(mapMedia)
}
