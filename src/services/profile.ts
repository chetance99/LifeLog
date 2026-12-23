import { AVATAR_BUCKET, MEDIA_BUCKET, SIGNED_URL_TTL_SECONDS } from '@/lib/env'
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from '@/lib/constants'
import { AppError, getSupabase } from '@/lib/supabase'
import { extensionOf, sanitizeFileName } from '@/lib/utils'
import { validateAvatarFile, readImageDimensions, validateMediaFile, kindForMime } from '@/lib/media-validation'
import type { MediaAsset, NotificationPrefs, Profile, ThemePreference } from '@/types/domain'
import {
  mapMedia,
  mapProfile,
  type MediaRow,
  type ProfileRow,
} from './rows'

// ---------------------------------------------------------------------------
// Private signed URLs
// ---------------------------------------------------------------------------

export async function createSignedUrl(
  path: string | null | undefined,
  bucket: string = MEDIA_BUCKET,
): Promise<string | null> {
  if (!path) return null
  const { data, error } = await getSupabase()
    .storage.from(bucket)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS)
  if (error) throw error
  return data.signedUrl
}

export async function createSignedUrls(
  paths: string[],
  bucket: string = MEDIA_BUCKET,
): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))]
  if (unique.length === 0) return {}
  const map: Record<string, string> = {}
  // Keep request batches modest so large galleries do not hit URL or payload limits.
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50)
    const { data, error } = await getSupabase()
      .storage.from(bucket)
      .createSignedUrls(chunk, SIGNED_URL_TTL_SECONDS)
    if (error) throw error
    for (const item of data ?? []) {
      if (item.path && item.signedUrl && !item.error) map[item.path] = item.signedUrl
    }
  }
  return map
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  if (!data) {
    throw new AppError(
      'PROFILE_MISSING',
      'Your profile could not be found. Try signing out and back in, or confirm the database migrations were applied.',
    )
  }
  return mapProfile(data as ProfileRow)
}

export interface ProfileUpdate {
  displayName?: string
  bio?: string
  avatarPath?: string | null
  theme?: ThemePreference
  notificationPrefs?: Partial<NotificationPrefs>
  exportIncludeMedia?: boolean
}

export async function updateProfile(
  userId: string,
  patch: ProfileUpdate,
  current?: Profile,
): Promise<Profile> {
  const row: Record<string, unknown> = {}
  if (patch.displayName !== undefined) row.display_name = patch.displayName.trim()
  if (patch.bio !== undefined) row.bio = patch.bio.trim()
  if (patch.avatarPath !== undefined) row.avatar_path = patch.avatarPath
  if (patch.theme !== undefined) row.theme = patch.theme
  if (patch.exportIncludeMedia !== undefined) row.export_include_media = patch.exportIncludeMedia
  if (patch.notificationPrefs !== undefined) {
    const base: NotificationPrefs = current?.notificationPrefs ?? {
      badgeAwards: true,
      goalReminders: true,
      weeklyRecap: true,
    }
    row.notification_prefs = { ...base, ...patch.notificationPrefs }
  }
  const { data, error } = await getSupabase()
    .from('profiles')
    .update(row)
    .eq('id', userId)
    .select('*')
    .single()
  if (error) throw error
  return mapProfile(data as ProfileRow)
}

export async function uploadAvatarFile(userId: string, file: File): Promise<string> {
  const validationError = validateAvatarFile(file)
  if (validationError) throw new AppError('INVALID_AVATAR', validationError)
  const ext = extensionOf(file.name) || (file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg')
  const path = `${userId}/avatar-${crypto.randomUUID()}.${ext}`
  const { error } = await getSupabase()
    .storage.from(AVATAR_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false, cacheControl: '0' })
  if (error) throw error
  return path
}

export async function removeAvatarFile(path: string): Promise<void> {
  const { error } = await getSupabase().storage.from(AVATAR_BUCKET).remove([path])
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Media upload + deletion
// ---------------------------------------------------------------------------

export async function uploadMediaFile(
  userId: string,
  file: File,
  collectionId: string | null = null,
): Promise<MediaAsset> {
  const validation = validateMediaFile(file)
  if (!validation.ok || !validation.kind) {
    throw new AppError('INVALID_FILE', validation.error ?? 'This file cannot be uploaded.')
  }

  const supabase = getSupabase()
  const safeName = sanitizeFileName(file.name).replace(/\s+/g, '-')
  const path = `${userId}/${crypto.randomUUID()}/${crypto.randomUUID()}-${safeName}`

  const { error: uploadError } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false, cacheControl: '0' })
  if (uploadError) throw uploadError

  const dimensions = await readImageDimensions(file)

  const { data, error: insertError } = await supabase
    .from('media_assets')
    .insert({
      user_id: userId,
      collection_id: collectionId,
      storage_path: path,
      file_name: file.name.slice(0, 255),
      mime_type: file.type,
      size_bytes: file.size,
      kind: validation.kind ?? kindForMime(file.type),
      width: dimensions?.width ?? null,
      height: dimensions?.height ?? null,
    })
    .select('*')
    .single()

  if (insertError) {
    // Compensate so failed metadata writes do not leave unreachable objects.
    await supabase.storage.from(MEDIA_BUCKET).remove([path]).catch(() => undefined)
    throw insertError
  }

  return mapMedia(data as MediaRow)
}

export async function deleteMediaAsset(asset: Pick<MediaAsset, 'id' | 'storagePath'>): Promise<void> {
  const supabase = getSupabase()
  // Remove the private object first. The database row is only removed after
  // the object is gone, so a failed cleanup can safely be retried.
  const { error: storageError } = await supabase.storage
    .from(MEDIA_BUCKET)
    .remove([asset.storagePath])
  if (storageError) throw storageError
  const { error } = await supabase.from('media_assets').delete().eq('id', asset.id)
  if (error) throw error
}

export async function removeMediaObjects(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  const supabase = getSupabase()
  for (let i = 0; i < paths.length; i += 80) {
    const chunk = paths.slice(i, i + 80)
    const { error } = await supabase.storage.from(MEDIA_BUCKET).remove(chunk)
    if (error) throw error
  }
}

export type MediaEntityKind = 'achievement' | 'journal' | 'timeline_event'

const MEDIA_ENTITY_CONFIG: Record<
  MediaEntityKind,
  { joinTable: string; foreignKey: string; entityTable: string }
> = {
  achievement: { joinTable: 'achievement_media', foreignKey: 'achievement_id', entityTable: 'achievements' },
  journal: { joinTable: 'journal_entry_media', foreignKey: 'journal_entry_id', entityTable: 'journal_entries' },
  timeline_event: { joinTable: 'timeline_event_media', foreignKey: 'timeline_event_id', entityTable: 'timeline_events' },
}

/**
 * Replaces the media links for an entity and optionally updates its cover.
 * Uploaded files should already have media_assets rows before calling this.
 */
export async function syncEntityMedia(
  kind: MediaEntityKind,
  entityId: string,
  userId: string,
  mediaIds: string[],
  coverMediaId: string | null,
): Promise<void> {
  const supabase = getSupabase()
  const config = MEDIA_ENTITY_CONFIG[kind]
  const uniqueIds = [...new Set(mediaIds)]

  const { error: deleteError } = await supabase
    .from(config.joinTable)
    .delete()
    .eq(config.foreignKey, entityId)
    .eq('user_id', userId)
  if (deleteError) throw deleteError

  if (uniqueIds.length > 0) {
    const rows = uniqueIds.map((mediaId, index) => ({
      [config.foreignKey]: entityId,
      media_id: mediaId,
      user_id: userId,
      sort_order: index,
    }))
    const { error: insertError } = await supabase.from(config.joinTable).insert(rows)
    if (insertError) throw insertError
  }

  const { error: coverError } = await supabase
    .from(config.entityTable)
    .update({ cover_media_id: coverMediaId })
    .eq('id', entityId)
    .eq('user_id', userId)
  if (coverError) throw coverError
}

export const MEDIA_LIMITS = {
  imageBytes: 8 * 1024 * 1024,
  documentBytes: 20 * 1024 * 1024,
  avatarBytes: AVATAR_MAX_BYTES,
  avatarTypes: AVATAR_MIME_TYPES,
}
