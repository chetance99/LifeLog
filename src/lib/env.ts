const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const rawKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  ''
).trim()

const validUrl = /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(rawUrl.replace(/\/$/, ''))
const validKey = rawKey.length > 20 && !rawKey.toLowerCase().includes('your_')

export const supabaseConfig = {
  url: rawUrl.replace(/\/$/, ''),
  key: rawKey,
}

export const isSupabaseConfigured = validUrl && validKey

export const APP_NAME = 'LifeLog'
export const MEDIA_BUCKET = 'lifelog-media'
export const AVATAR_BUCKET = 'lifelog-avatars'
export const SIGNED_URL_TTL_SECONDS = 60 * 15
