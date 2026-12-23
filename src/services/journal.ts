import { getSupabase, getErrorMessage, PartialSaveError } from '@/lib/supabase'
import { todayIso } from '@/lib/utils'
import { MAX_TAGS } from '@/lib/constants'
import type { Achievement, JournalEntry } from '@/types/domain'
import {
  mapAchievement,
  mapCategory,
  mapJournal,
  mapMedia,
  type AchievementRow,
  type CategoryRow,
  type JournalRow,
  type MediaRow,
} from './rows'
import { syncEntityMedia, uploadMediaFile } from './profile'

const JOURNAL_SELECT = `
  *,
  tags:journal_entry_tags(tag:tags(id, name)),
  media:journal_entry_media(sort_order, media:media_assets(*)),
  achievements:journal_entry_achievements(achievement:achievements(*, category:categories(*)))
`

interface JournalJoinRow extends JournalRow {
  tags?: Array<{ tag: { id: string; name: string } | null }> | null
  media?: Array<{ sort_order: number; media: MediaRow | null }> | null
  achievements?: Array<{
    achievement: (AchievementRow & { category?: CategoryRow | null }) | null
  }> | null
}

function mapJournalWithRelations(row: JournalJoinRow): JournalEntry {
  const entry = mapJournal(row)
  entry.tags = (row.tags ?? [])
    .map((link) => link.tag?.name)
    .filter((name): name is string => Boolean(name))
    .sort((a, b) => a.localeCompare(b))

  entry.media = (row.media ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((link) => (link.media ? mapMedia(link.media) : null))
    .filter((m): m is NonNullable<typeof m> => m !== null)

  const linked: Achievement[] = []
  for (const link of row.achievements ?? []) {
    if (!link.achievement) continue
    const achievement = mapAchievement(link.achievement)
    achievement.category = link.achievement.category ? mapCategory(link.achievement.category) : undefined
    linked.push(achievement)
  }
  entry.linkedAchievements = linked
  return entry
}

export interface JournalFilters {
  search?: string
  tag?: string
  achievementId?: string
  sort?: 'newest' | 'oldest' | 'title'
}

export async function fetchJournalEntries(filters: JournalFilters = {}): Promise<JournalEntry[]> {
  const supabase = getSupabase()
  let allowedIds: string[] | null = null

  if (filters.achievementId) {
    const { data: links, error: linkError } = await supabase
      .from('journal_entry_achievements')
      .select('journal_entry_id')
      .eq('achievement_id', filters.achievementId)
    if (linkError) throw linkError
    allowedIds = ((links ?? []) as Array<{ journal_entry_id: string }>).map((l) => l.journal_entry_id)
    if (allowedIds.length === 0) return []
  }

  let query = supabase.from('journal_entries').select(JOURNAL_SELECT).limit(400)
  if (allowedIds) query = query.in('id', allowedIds)

  const term = (filters.search ?? '').trim().replace(/[,()]/g, ' ').replace(/%/g, '').slice(0, 80)
  if (term) query = query.or(`title.ilike.%${term}%,content_text.ilike.%${term}%`)

  if (filters.sort === 'oldest') {
    query = query.order('entry_date', { ascending: true }).order('created_at', { ascending: true })
  } else if (filters.sort === 'title') {
    query = query.order('title', { ascending: true })
  } else {
    query = query.order('entry_date', { ascending: false }).order('created_at', { ascending: false })
  }

  const { data, error } = await query
  if (error) throw error

  let entries = ((data ?? []) as unknown as JournalJoinRow[]).map((row) => mapJournalWithRelations(row))
  const wantedTag = filters.tag?.trim().toLowerCase()
  if (wantedTag) {
    entries = entries.filter((entry) => entry.tags?.some((tag) => tag.toLowerCase() === wantedTag))
  }
  return entries
}

export async function fetchRecentJournal(limit = 3): Promise<JournalEntry[]> {
  const { data, error } = await getSupabase()
    .from('journal_entries')
    .select(JOURNAL_SELECT)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return ((data ?? []) as unknown as JournalJoinRow[]).map((row) => mapJournalWithRelations(row))
}

export async function fetchJournalEntry(id: string): Promise<JournalEntry> {
  const { data, error } = await getSupabase()
    .from('journal_entries')
    .select(JOURNAL_SELECT)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!data) {
    const notFound = new Error('Journal entry not found.') as Error & { code?: string }
    notFound.code = 'NOT_FOUND'
    throw notFound
  }
  return mapJournalWithRelations(data as unknown as JournalJoinRow)
}

export async function fetchUserTags(): Promise<string[]> {
  const { data, error } = await getSupabase().from('tags').select('name').order('name')
  if (error) throw error
  return ((data ?? []) as Array<{ name: string }>).map((tag) => tag.name)
}

export interface JournalValues {
  title: string
  contentJson: Record<string, unknown>
  contentText: string
  entryDate: string
  tags: string[]
  achievementIds: string[]
}

export interface SaveJournalArgs {
  userId: string
  id?: string
  values: JournalValues
  mediaIds: string[]
  coverMediaId: string | null
  newFiles: File[]
}

function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of tags) {
    const tag = raw.replace(/\s+/g, ' ').trim().slice(0, 28)
    if (!tag) continue
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(tag)
    if (result.length >= MAX_TAGS) break
  }
  return result
}

async function syncJournalTags(userId: string, entryId: string, tagNames: string[]): Promise<void> {
  const supabase = getSupabase()
  const names = normalizeTags(tagNames)

  const { error: clearError } = await supabase
    .from('journal_entry_tags')
    .delete()
    .eq('journal_entry_id', entryId)
    .eq('user_id', userId)
  if (clearError) throw clearError

  if (names.length === 0) return

  const normalized = names.map((name) => name.toLowerCase())
  const { error: upsertError } = await supabase
    .from('tags')
    .upsert(
      names.map((name) => ({ user_id: userId, name })),
      { onConflict: 'user_id,name_normalized', ignoreDuplicates: true },
    )
  if (upsertError) throw upsertError

  const { data: tagRows, error: tagError } = await supabase
    .from('tags')
    .select('id,name_normalized')
    .eq('user_id', userId)
    .in('name_normalized', normalized)
  if (tagError) throw tagError

  const rows = ((tagRows ?? []) as Array<{ id: string }>).map((tag) => ({
    journal_entry_id: entryId,
    tag_id: tag.id,
    user_id: userId,
  }))
  if (rows.length > 0) {
    const { error: insertError } = await supabase.from('journal_entry_tags').insert(rows)
    if (insertError) throw insertError
  }
}

async function syncJournalAchievements(
  userId: string,
  entryId: string,
  achievementIds: string[],
): Promise<void> {
  const supabase = getSupabase()
  const { error: clearError } = await supabase
    .from('journal_entry_achievements')
    .delete()
    .eq('journal_entry_id', entryId)
    .eq('user_id', userId)
  if (clearError) throw clearError

  const unique = [...new Set(achievementIds)]
  if (unique.length === 0) return
  const { error: insertError } = await supabase
    .from('journal_entry_achievements')
    .insert(unique.map((achievementId) => ({ journal_entry_id: entryId, achievement_id: achievementId, user_id: userId })))
  if (insertError) throw insertError
}

export async function saveJournalWithMedia(args: SaveJournalArgs): Promise<{ id: string }> {
  const supabase = getSupabase()
  let id = args.id

  const baseRow = {
    title: args.values.title.trim(),
    content_json: args.values.contentJson,
    content_text: args.values.contentText,
    entry_date: args.values.entryDate,
  }

  if (id) {
    const { error } = await supabase
      .from('journal_entries')
      .update({ ...baseRow, cover_media_id: null })
      .eq('id', id)
    if (error) throw error
  } else {
    const { data, error } = await supabase
      .from('journal_entries')
      .insert({ ...baseRow, user_id: args.userId, cover_media_id: null })
      .select('id')
      .single()
    if (error) throw error
    id = data.id as string
  }

  let cover = args.coverMediaId
  const uploadedIds: string[] = []

  try {
    await syncJournalTags(args.userId, id, args.values.tags)
    await syncJournalAchievements(args.userId, id, args.values.achievementIds)
  } catch (error) {
    throw new PartialSaveError(id, `The entry was saved, but its tags or links could not be updated: ${getErrorMessage(error)}`)
  }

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
    await syncEntityMedia('journal', id, args.userId, [...args.mediaIds, ...uploadedIds], cover)
  } catch (error) {
    throw new PartialSaveError(id, `The entry was saved, but its photos could not be updated: ${getErrorMessage(error)}`)
  }

  if (uploadError) {
    throw new PartialSaveError(id, `The entry was saved, but some photos could not be uploaded: ${getErrorMessage(uploadError)}`)
  }

  return { id }
}

export async function deleteJournalEntry(id: string): Promise<void> {
  const { error } = await getSupabase().from('journal_entries').delete().eq('id', id)
  if (error) throw error
}

export async function setJournalPinned(id: string, pinned: boolean): Promise<void> {
  const { error } = await getSupabase()
    .from('journal_entries')
    .update({ is_pinned: pinned, pinned_at: pinned ? new Date().toISOString() : null })
    .eq('id', id)
  if (error) throw error
}

export function emptyJournalValues(): JournalValues {
  return {
    title: '',
    contentJson: {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    },
    contentText: '',
    entryDate: todayIso(),
    tags: [],
    achievementIds: [],
  }
}
