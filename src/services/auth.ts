import { getSupabase } from '@/lib/supabase'

/** Absolute in-app URL that respects the deployment base path (e.g. /LifeLog/). */
function appUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/'
  return `${window.location.origin}${base}${path.replace(/^\/+/, '')}`
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await getSupabase().auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

export async function signUpWithEmail(displayName: string, email: string, password: string) {
  const { data, error } = await getSupabase().auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: appUrl('auth/callback'),
    },
  })
  if (error) throw error
  return data
}

export async function resendConfirmation(email: string) {
  const { error } = await getSupabase().auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: appUrl('auth/callback') },
  })
  if (error) throw error
}

export async function sendPasswordReset(email: string) {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: appUrl('auth/reset-password'),
  })
  if (error) throw error
}

export async function updatePassword(password: string) {
  const { error } = await getSupabase().auth.updateUser({ password })
  if (error) throw error
}

/**
 * Confirms the signed-in user knows their password before sensitive actions.
 * Supabase password sign-in re-verifies credentials without creating a new session.
 */
export async function verifyCurrentPassword(email: string, password: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signOutCurrentDevice() {
  const { error } = await getSupabase().auth.signOut({ scope: 'local' })
  if (error) throw error
}
