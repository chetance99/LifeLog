import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabaseConfig } from './env'

let client: SupabaseClient | null = null

if (isSupabaseConfigured) {
  client = createClient(supabaseConfig.url, supabaseConfig.key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  })
}

/** Returns the configured client or throws a setup-focused error. */
export function getSupabase(): SupabaseClient {
  if (!client) {
    throw new AppError(
      'SETUP_REQUIRED',
      'LifeLog is not connected to Supabase yet. Add your project URL and publishable key to .env.local, then restart the app.',
    )
  }
  return client
}

export { client as supabase }

export class AppError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
  }
}

/** Thrown when an entity saved but one or more attachments failed to upload. */
export class PartialSaveError extends AppError {
  savedId: string
  constructor(savedId: string, message: string) {
    super('PARTIAL_SAVE', message)
    this.name = 'PartialSaveError'
    this.savedId = savedId
  }
}

interface ErrorLike {
  code?: string
  message?: string
  details?: string
  hint?: string
  status?: number
  name?: string
}

export function getErrorMessage(error: unknown): string {
  if (!error) return 'Something went wrong. Please try again.'
  if (typeof error === 'string') return error
  if (error instanceof AppError) return error.message

  const e = error as ErrorLike
  const message = e.message ?? ''
  const code = e.code ?? ''
  const lower = message.toLowerCase()

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed')
  ) {
    return 'We could not reach the server. Check your connection and try again.'
  }
  if (code === 'invalid_credentials' || lower.includes('invalid login credentials')) {
    return 'That email and password combination does not match our records.'
  }
  if (code === 'email_not_confirmed' || lower.includes('email not confirmed')) {
    return 'Please confirm your email address first. Check your inbox for the confirmation link.'
  }
  if (code === 'user_already_exists' || lower.includes('already registered')) {
    return 'An account with this email already exists. Try signing in instead.'
  }
  if (code === 'over_email_send_rate_limit' || lower.includes('rate limit')) {
    return 'Too many attempts. Please wait a moment and try again.'
  }
  if (lower.includes('invalid refresh token') || lower.includes('refresh token not found')) {
    return 'Your session has expired. Please sign in again.'
  }
  if (code === '42501' || lower.includes('row-level security')) {
    return 'You do not have access to that record.'
  }
  if (code === '23505' || lower.includes('duplicate key')) {
    if (lower.includes('already been converted')) return message
    return 'That item already exists.'
  }
  if (message) return message
  return 'Something went wrong. Please try again.'
}
