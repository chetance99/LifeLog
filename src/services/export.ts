import { downloadZip } from 'client-zip'
import { AVATAR_BUCKET, MEDIA_BUCKET } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'
import { sanitizeFileName, todayIso } from '@/lib/utils'
import { createSignedUrl } from './profile'
import type { Profile } from '@/types/domain'

async function selectAll(table: string, orderColumn?: string): Promise<unknown[]> {
  let query = getSupabase().from(table).select('*')
  if (orderColumn) query = query.order(orderColumn, { ascending: true })
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

export async function collectExportBundle(profile: Profile) {
  const [
    categories,
    achievementTemplates,
    achievements,
    badgeDefinitions,
    userBadges,
    journalEntries,
    tags,
    journalEntryTags,
    journalEntryAchievements,
    goals,
    goalMilestones,
    goalProgressHistory,
    memoryCollections,
    mediaAssets,
    timelineEvents,
    achievementMedia,
    journalEntryMedia,
    timelineEventMedia,
  ] = await Promise.all([
    selectAll('categories', 'sort_order'),
    selectAll('achievement_templates', 'sort_order'),
    selectAll('achievements', 'achieved_on'),
    selectAll('badge_definitions', 'threshold'),
    selectAll('user_badges', 'awarded_at'),
    selectAll('journal_entries', 'entry_date'),
    selectAll('tags', 'name'),
    selectAll('journal_entry_tags', 'created_at'),
    selectAll('journal_entry_achievements', 'created_at'),
    selectAll('goals', 'created_at'),
    selectAll('goal_milestones', 'sort_order'),
    selectAll('goal_progress_history', 'recorded_at'),
    selectAll('memory_collections', 'name'),
    selectAll('media_assets', 'created_at'),
    selectAll('timeline_events', 'event_date'),
    selectAll('achievement_media', 'created_at'),
    selectAll('journal_entry_media', 'created_at'),
    selectAll('timeline_event_media', 'created_at'),
  ])

  // The profile record is personal; omit the raw auth identifier from the bundle.
  const { id: _id, ...safeProfile } = profile
  void _id

  return {
    exportedAt: new Date().toISOString(),
    application: 'LifeLog',
    formatVersion: 1,
    profile: safeProfile,
    categories,
    achievementTemplates,
    achievements,
    badgeDefinitions,
    userBadges,
    journalEntries,
    tags,
    journalEntryTags,
    journalEntryAchievements,
    goals,
    goalMilestones,
    goalProgressHistory,
    memoryCollections,
    mediaAssets,
    timelineEvents,
    achievementMedia,
    journalEntryMedia,
    timelineEventMedia,
  }
}

export interface ExportProgress {
  phase: 'collecting' | 'media' | 'packaging' | 'done'
  current: number
  total: number
  label: string
}

export interface MediaExportInput {
  id: string
  path: string
  fileName: string
  kind: string
  createdAt: string
}

/** Loads every Vault file (paged) so media export is not limited by gallery pagination. */
export async function fetchAllMediaForExport(): Promise<MediaExportInput[]> {
  const pageSize = 500
  const results: MediaExportInput[] = []
  for (let offset = 0; offset < 50_000; offset += pageSize) {
    const { data, error } = await getSupabase()
      .from('media_assets')
      .select('id,storage_path,file_name,kind,created_at')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1)
    if (error) throw error
    const rows = (data ?? []) as Array<{
      id: string
      storage_path: string
      file_name: string
      kind: string
      created_at: string
    }>
    for (const row of rows) {
      results.push({
        id: row.id,
        path: row.storage_path,
        fileName: row.file_name,
        kind: row.kind,
        createdAt: row.created_at,
      })
    }
    if (rows.length < pageSize) break
  }
  return results
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export async function exportAccountArchive(
  profile: Profile,
  options: { includeMedia: boolean; media: MediaExportInput[]; onProgress?: (progress: ExportProgress) => void },
): Promise<{ downloaded: boolean; filesIncluded: number; failures: string[] }> {
  const { onProgress, includeMedia, media } = options
  onProgress?.({ phase: 'collecting', current: 0, total: 1, label: 'Collecting your records…' })
  const bundle = await collectExportBundle(profile)

  const files: Array<{ name: string; input: Blob | string; lastModified?: Date }> = [
    {
      name: 'lifelog-data.json',
      input: JSON.stringify(bundle, null, 2),
      lastModified: new Date(),
    },
  ]

  const failures: string[] = []
  let included = 0

  if (includeMedia) {
    const mediaItems = [
      ...media.map((m) => ({ ...m, bucket: MEDIA_BUCKET, folder: m.kind === 'image' ? 'photos' : 'documents' })),
      ...(profile.avatarPath
        ? [
            {
              id: 'avatar',
              path: profile.avatarPath,
              fileName: 'profile-photo',
              kind: 'image',
              createdAt: profile.updatedAt,
              bucket: AVATAR_BUCKET,
              folder: 'profile',
            },
          ]
        : []),
    ]
    const total = mediaItems.length
    let current = 0

    for (const item of mediaItems) {
      current += 1
      onProgress?.({
        phase: 'media',
        current,
        total,
        label: `Packing ${item.folder} (${current} of ${total})…`,
      })
      try {
        const signedUrl = await createSignedUrl(item.path, item.bucket)
        if (!signedUrl) throw new Error('Could not create a download link.')
        const response = await fetch(signedUrl, { cache: 'no-store' })
        if (!response.ok) throw new Error(`Download failed (${response.status}).`)
        const blob = await response.blob()
        const prefix = item.id === 'avatar' ? '' : `${item.id.slice(0, 8)}-`
        files.push({
          name: `media/${item.folder}/${prefix}${sanitizeFileName(item.fileName)}`,
          input: blob,
          lastModified: new Date(item.createdAt),
        })
        included += 1
      } catch (error) {
        failures.push(`${item.path}: ${error instanceof Error ? error.message : 'download failed'}`)
      }
    }
  }

  if (failures.length > 0) {
    files.push({
      name: 'export-notes.txt',
      input: `Some media could not be included in this archive:\n\n${failures.join('\n')}\n\nYour JSON data is complete. You can download the missing files individually from the Memory Vault.\n`,
    })
  }

  onProgress?.({ phase: 'packaging', current: 0, total: 1, label: 'Building your archive…' })
  const zipBlob = await downloadZip(files).blob()
  triggerDownload(zipBlob, `lifelog-export-${todayIso()}.zip`)
  onProgress?.({ phase: 'done', current: 1, total: 1, label: 'Export downloaded.' })

  return { downloaded: true, filesIncluded: included, failures }
}

// ---------------------------------------------------------------------------
// Account deletion helpers
// ---------------------------------------------------------------------------

async function listAllObjects(bucket: string, prefix: string, depth = 0): Promise<string[]> {
  const supabase = getSupabase()
  const paths: string[] = []
  let offset = 0

  while (offset < 5000) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, {
      limit: 100,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    })
    if (error) throw error
    const entries = data ?? []
    for (const entry of entries) {
      const fullPath = `${prefix}/${entry.name}`
      const isFolder = entry.id === null || (!entry.metadata && !entry.updated_at)
      if (isFolder) {
        if (depth < 3) paths.push(...(await listAllObjects(bucket, fullPath, depth + 1)))
      } else {
        paths.push(fullPath)
      }
    }
    if (entries.length < 100) break
    offset += 100
  }
  return paths
}

/** Deletes every stored object under the user's folder in both private buckets. */
export async function deleteAllAccountStorage(userId: string): Promise<void> {
  const supabase = getSupabase()
  for (const bucket of [MEDIA_BUCKET, AVATAR_BUCKET]) {
    const paths = await listAllObjects(bucket, userId)
    for (let i = 0; i < paths.length; i += 80) {
      const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 80))
      if (error) throw error
    }
  }
}

export async function deleteOwnAccount(): Promise<void> {
  const { error } = await getSupabase().rpc('delete_own_account')
  if (error) throw error
}
