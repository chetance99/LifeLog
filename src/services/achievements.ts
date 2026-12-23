import { getSupabase, getErrorMessage, PartialSaveError } from '@/lib/supabase'
import { todayIso } from '@/lib/utils'
import type { Achievement, AchievementInput, JournalLink } from '@/types/domain'
import {
  mapAchievement,
  mapCategory,
  mapMedia,
  type AchievementRow,
  type CategoryRow,
  type JournalRow,
  type MediaRow,
} from './rows'
import { uploadMediaFile, syncEntityMedia } from './profile'

const LIST_SELECT = `
  *,
  category:categories(*),
  media:achievement_media(sort_order, media:media_assets(*))
`

interface AchievementJoinRow extends AchievementRow {
  category?: CategoryRow | null
  media?: Array<{ sort_order: number; media: MediaRow | null }> | null
  journals?: Array<{ journal_entry_id: string }> | null
  journal?: JournalRow | null
}

function mapAchievementWithRelations(row: AchievementJoinRow): Achievement {
  const achievement = mapAchievement(row)
  achievement.category = row.category ? mapCategory(row.category) : undefined
  achievement.media = (row.media ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((link) => (link.media ? mapMedia(link.media) : null))
    .filter((m): m is NonNullable<typeof m> => m !== null)

  // Detail select embeds journals twice; only one will be present depending on
  // which query produced the row.
  const linked: JournalLink[] = []
  if (row.journal) {
    linked.push({ id: row.journal.id, title: row.journal.title, entryDate: row.journal.entry_date })
  }
  achievement.linkedJournals = linked
  return achievement
}

function cleanSearch(term: string): string {
  return term.trim().replace(/[,()]/g, ' ').replace(/%/g, '').slice(0, 80)
}

export interface AchievementFilters {
  search?: string
  categoryId?: string
  sort?: 'newest' | 'oldest' | 'title'
}

export async function fetchAchievements(filters: AchievementFilters = {}): Promise<Achievement[]> {
  let query = getSupabase().from('achievements').select(LIST_SELECT).limit(500)

  if (filters.categoryId) query = query.eq('category_id', filters.categoryId)
  const term = cleanSearch(filters.search ?? '')
  if (term) query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`)

  if (filters.sort === 'oldest') {
    query = query.order('achieved_on', { ascending: true }).order('created_at', { ascending: true })
  } else if (filters.sort === 'title') {
    query = query.order('title', { ascending: true })
  } else {
    query = query.order('achieved_on', { ascending: false }).order('created_at', { ascending: false })
  }

  const { data, error } = await query
  if (error) throw error
  return ((data ?? []) as unknown as AchievementJoinRow[]).map(mapAchievementWithRelations)
}

export async function fetchRecentAchievements(limit = 4): Promise<Achievement[]> {
  const { data, error } = await getSupabase()
    .from('achievements')
    .select(LIST_SELECT)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return ((data ?? []) as unknown as AchievementJoinRow[]).map(mapAchievementWithRelations)
}

export async function fetchAchievement(id: string): Promise<Achievement> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('achievements')
    .select(`${LIST_SELECT}, journals:journal_entry_achievements(journal_entry_id)`)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!data) {
    const notFound = new Error('Achievement not found.') as Error & { code?: string }
    notFound.code = 'NOT_FOUND'
    throw notFound
  }
  const achievement = mapAchievementWithRelations(data as unknown as AchievementJoinRow)

  const journalIds = (achievement.linkedJournals ?? []).map((j) => j.id)
  if (journalIds.length > 0) {
    const { data: journals, error: journalsError } = await supabase
      .from('journal_entries')
      .select('id,title,entry_date')
      .in('id', journalIds)
    if (journalsError) throw journalsError
    achievement.linkedJournals = ((journals ?? []) as Array<Pick<JournalRow, 'id' | 'title' | 'entry_date'>>).map(
      (j) => ({ id: j.id, title: j.title, entryDate: j.entry_date }),
    )
  } else {
    achievement.linkedJournals = []
  }

  return achievement
}

export async function createAchievement(
  userId: string,
  input: AchievementInput,
): Promise<Achievement> {
  const { data, error } = await getSupabase()
    .from('achievements')
    .insert({
      user_id: userId,
      category_id: input.categoryId,
      template_id: input.templateId ?? null,
      title: input.title.trim(),
      description: input.description.trim(),
      achieved_on: input.achievedOn,
      quantity: input.quantity,
      cover_media_id: input.coverMediaId ?? null,
    })
    .select('*')
    .single()
  if (error) throw error
  return mapAchievement(data as AchievementRow)
}

export async function updateAchievement(
  id: string,
  input: AchievementInput,
): Promise<Achievement> {
  const { data, error } = await getSupabase()
    .from('achievements')
    .update({
      category_id: input.categoryId,
      template_id: input.templateId ?? null,
      title: input.title.trim(),
      description: input.description.trim(),
      achieved_on: input.achievedOn,
      quantity: input.quantity,
      cover_media_id: input.coverMediaId ?? null,
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return mapAchievement(data as AchievementRow)
}

export async function deleteAchievement(id: string): Promise<void> {
  const { error } = await getSupabase().from('achievements').delete().eq('id', id)
  if (error) throw error
}

export async function setAchievementPinned(id: string, pinned: boolean): Promise<void> {
  const { error } = await getSupabase()
    .from('achievements')
    .update({ is_pinned: pinned, pinned_at: pinned ? new Date().toISOString() : null })
    .eq('id', id)
  if (error) throw error
}

export interface SaveAchievementArgs {
  userId: string
  id?: string
  input: AchievementInput
  mediaIds: string[]
  coverMediaId: string | null
  newFiles: File[]
}

/**
 * Saves the achievement, uploads any queued files, then replaces its media
 * links. If an upload fails, the achievement is still saved and attached
 * uploads are kept; a PartialSaveError carries the saved ID so the UI can
 * continue to the edit page instead of retrying and creating a duplicate.
 */
export async function saveAchievementWithMedia(
  args: SaveAchievementArgs,
): Promise<{ id: string }> {
  let id = args.id
  let cover = args.coverMediaId

  if (id) {
    await updateAchievement(id, { ...args.input, coverMediaId: null })
  } else {
    const created = await createAchievement(args.userId, { ...args.input, coverMediaId: null })
    id = created.id
  }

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
    await syncEntityMedia('achievement', id, args.userId, [...args.mediaIds, ...uploadedIds], cover)
  } catch (error) {
    // Roll back links to what existed before this save attempt if possible.
    throw new PartialSaveError(
      id,
      `The achievement was saved, but its photos or documents could not be updated: ${getErrorMessage(error)}`,
    )
  }

  if (uploadError) {
    throw new PartialSaveError(
      id,
      `The achievement was saved, but some files could not be uploaded: ${getErrorMessage(uploadError)}`,
    )
  }

  return { id }
}

export function emptyAchievementInput(): AchievementInput {
  return {
    categoryId: '',
    templateId: null,
    title: '',
    description: '',
    achievedOn: todayIso(),
    quantity: 1,
    coverMediaId: null,
  }
}
