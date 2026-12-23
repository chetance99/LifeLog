import { AppError, getSupabase } from '@/lib/supabase'
import type { MediaAsset, MemoryCollection, TimelineEvent } from '@/types/domain'
import {
  mapCollection,
  mapMedia,
  mapTimelineEvent,
  type CollectionRow,
  type MediaRow,
  type TimelineEventRow,
} from './rows'

export function attachmentCount(tokens: unknown): number {
  return Array.isArray(tokens) ? tokens.length : 0
}

export interface MediaFilters {
  kind?: 'all' | 'image' | 'document'
  collectionId?: string
  attachment?: 'all' | 'linked' | 'unlinked'
  search?: string
}

interface MediaJoinRow extends MediaRow {
  achievement_links?: unknown[] | null
  journal_links?: unknown[] | null
  event_links?: unknown[] | null
}

export interface MediaWithLinkCount extends MediaAsset {
  linkCount: number
}

const MEDIA_LINK_SELECT = `
  *,
  achievement_links:achievement_media(achievement_id),
  journal_links:journal_entry_media(journal_entry_id),
  event_links:timeline_event_media(timeline_event_id)
`

export async function fetchMediaAssets(filters: MediaFilters = {}): Promise<MediaWithLinkCount[]> {
  let query = getSupabase()
    .from('media_assets')
    .select(MEDIA_LINK_SELECT)
    .order('created_at', { ascending: false })
    .limit(600)

  if (filters.kind && filters.kind !== 'all') query = query.eq('kind', filters.kind)
  if (filters.collectionId) query = query.eq('collection_id', filters.collectionId)
  const term = (filters.search ?? '').trim().replace(/[,()]/g, ' ').replace(/%/g, '').slice(0, 80)
  if (term) query = query.or(`file_name.ilike.%${term}%,caption.ilike.%${term}%`)

  const { data, error } = await query
  if (error) throw error

  let media = ((data ?? []) as MediaJoinRow[]).map((row) => {
    const asset = mapMedia(row)
    return {
      ...asset,
      linkCount:
        attachmentCount(row.achievement_links) +
        attachmentCount(row.journal_links) +
        attachmentCount(row.event_links),
    }
  })

  if (filters.attachment === 'linked') media = media.filter((m) => m.linkCount > 0)
  if (filters.attachment === 'unlinked') media = media.filter((m) => m.linkCount === 0)
  return media
}

export async function fetchCollections(): Promise<MemoryCollection[]> {
  const { data, error } = await getSupabase()
    .from('memory_collections')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return ((data ?? []) as CollectionRow[]).map(mapCollection)
}

export async function createCollection(
  userId: string,
  input: { name: string; color: string },
): Promise<MemoryCollection> {
  const { data, error } = await getSupabase()
    .from('memory_collections')
    .insert({ user_id: userId, name: input.name.trim(), color: input.color })
    .select('*')
    .single()
  if (error) {
    if (error.code === '23505') {
      throw new AppError('DUPLICATE_COLLECTION', 'You already have a collection with that name.')
    }
    throw error
  }
  return mapCollection(data as CollectionRow)
}

export async function renameCollection(id: string, input: { name: string; color: string }): Promise<void> {
  const { error } = await getSupabase()
    .from('memory_collections')
    .update({ name: input.name.trim(), color: input.color })
    .eq('id', id)
  if (error) {
    if (error.code === '23505') {
      throw new AppError('DUPLICATE_COLLECTION', 'You already have a collection with that name.')
    }
    throw error
  }
}

export async function deleteCollection(id: string): Promise<void> {
  const { error } = await getSupabase().from('memory_collections').delete().eq('id', id)
  if (error) throw error
}

export async function updateMediaAsset(
  id: string,
  patch: { caption?: string; collectionId?: string | null; takenOn?: string | null },
): Promise<void> {
  const row: Record<string, unknown> = {}
  if (patch.caption !== undefined) row.caption = patch.caption.trim()
  if (patch.collectionId !== undefined) row.collection_id = patch.collectionId
  if (patch.takenOn !== undefined) row.taken_on = patch.takenOn || null
  const { error } = await getSupabase().from('media_assets').update(row).eq('id', id)
  if (error) throw error
}

export interface MediaLinks {
  achievements: Array<{ id: string; title: string; date: string }>
  journals: Array<{ id: string; title: string; date: string }>
  events: Array<{ id: string; title: string; date: string }>
}

interface LinkQueryRow {
  achievement_id?: string
  journal_entry_id?: string
  timeline_event_id?: string
  achievements?: { id: string; title: string; achieved_on: string } | null
  journal_entries?: { id: string; title: string; entry_date: string } | null
  timeline_events?: { id: string; title: string; event_date: string } | null
}

export async function fetchMediaLinks(mediaId: string): Promise<MediaLinks> {
  const supabase = getSupabase()
  const [a, j, e] = await Promise.all([
    supabase
      .from('achievement_media')
      .select('achievement_id, achievements(id,title,achieved_on)')
      .eq('media_id', mediaId),
    supabase
      .from('journal_entry_media')
      .select('journal_entry_id, journal_entries(id,title,entry_date)')
      .eq('media_id', mediaId),
    supabase
      .from('timeline_event_media')
      .select('timeline_event_id, timeline_events(id,title,event_date)')
      .eq('media_id', mediaId),
  ])
  if (a.error) throw a.error
  if (j.error) throw j.error
  if (e.error) throw e.error

  const achievementRows = (a.data ?? []) as unknown as LinkQueryRow[]
  const journalRows = (j.data ?? []) as unknown as LinkQueryRow[]
  const eventRows = (e.data ?? []) as unknown as LinkQueryRow[]

  return {
    achievements: achievementRows
      .map((row) => row.achievements)
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map((x) => ({ id: x.id, title: x.title, date: x.achieved_on })),
    journals: journalRows
      .map((row) => row.journal_entries)
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map((x) => ({ id: x.id, title: x.title, date: x.entry_date })),
    events: eventRows
      .map((row) => row.timeline_events)
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map((x) => ({ id: x.id, title: x.title, date: x.event_date })),
  }
}

export type LinkEntityKind = 'achievement' | 'journal' | 'event'

const LINK_CONFIG: Record<
  LinkEntityKind,
  { joinTable: string; entityTable: string; foreignKey: string; entityKey: string }
> = {
  achievement: {
    joinTable: 'achievement_media',
    entityTable: 'achievements',
    foreignKey: 'achievement_id',
    entityKey: 'achievement_id',
  },
  journal: {
    joinTable: 'journal_entry_media',
    entityTable: 'journal_entries',
    foreignKey: 'journal_entry_id',
    entityKey: 'journal_entry_id',
  },
  event: {
    joinTable: 'timeline_event_media',
    entityTable: 'timeline_events',
    foreignKey: 'timeline_event_id',
    entityKey: 'timeline_event_id',
  },
}

export async function linkMediaToEntity(
  kind: LinkEntityKind,
  entityId: string,
  mediaId: string,
  userId: string,
): Promise<void> {
  const config = LINK_CONFIG[kind]
  const { error } = await getSupabase()
    .from(config.joinTable)
    .insert({ [config.foreignKey]: entityId, media_id: mediaId, user_id: userId, sort_order: 0 })
  if (error) throw error
}

export async function unlinkMediaFromEntity(
  kind: LinkEntityKind,
  entityId: string,
  mediaId: string,
): Promise<void> {
  const supabase = getSupabase()
  const config = LINK_CONFIG[kind]
  const { error } = await supabase
    .from(config.joinTable)
    .delete()
    .eq(config.foreignKey, entityId)
    .eq('media_id', mediaId)
  if (error) throw error

  // If the removed image was the cover, clear the cover reference.
  const { error: coverError } = await supabase
    .from(config.entityTable)
    .update({ cover_media_id: null })
    .eq('id', entityId)
    .eq('cover_media_id', mediaId)
  if (coverError) throw coverError
}

// Re-exported for the media picker which loads all timeline events for linking.
export async function fetchAllTimelineEvents(): Promise<TimelineEvent[]> {
  const { data, error } = await getSupabase()
    .from('timeline_events')
    .select('*')
    .order('event_date', { ascending: false })
    .limit(300)
  if (error) throw error
  return ((data ?? []) as TimelineEventRow[]).map(mapTimelineEvent)
}
