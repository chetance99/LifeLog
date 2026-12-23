// Read-only live backend probe for LifeLog.
// Usage (from the project root, with .env.local populated):
//   node scripts/verify-backend.mjs
//
// Uses only the public (publishable/anon) key, so it never touches secrets.
// It confirms that the schema, functions, RPCs, RLS and buckets are reachable
// from the browser-facing API and that anonymous access is refused.

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

function loadEnvLocal() {
  const env = {}
  let text = ''
  try {
    text = readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
  } catch {
    // fall through to process env
  }
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (match && !line.trim().startsWith('#')) env[match[1]] = match[2].trim()
  }
  return {
    url: env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    key: env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  }
}

const { url, key } = loadEnvLocal()
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY in .env.local')
  process.exit(2)
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

const tables = [
  'profiles',
  'categories',
  'achievement_templates',
  'achievements',
  'achievement_media',
  'badge_definitions',
  'user_badges',
  'journal_entries',
  'journal_entry_tags',
  'journal_entry_media',
  'journal_entry_achievements',
  'tags',
  'goals',
  'goal_milestones',
  'goal_progress_history',
  'timeline_events',
  'timeline_event_media',
  'timeline_items',
  'media_assets',
  'memory_collections',
]

const rpcs = [
  ['get_badge_catalog', {}],
  ['set_goal_progress', { p_goal_id: '00000000-0000-4000-8000-000000000000', p_progress: 1, p_note: null }],
  ['set_milestone_completed', { p_milestone_id: '00000000-0000-4000-8000-000000000000', p_completed: true }],
  ['complete_goal', { p_goal_id: '00000000-0000-4000-8000-000000000000' }],
  ['reopen_goal', { p_goal_id: '00000000-0000-4000-8000-000000000000' }],
  ['set_goal_archived', { p_goal_id: '00000000-0000-4000-8000-000000000000', p_archived: true }],
  [
    'convert_goal_to_achievement',
    {
      p_goal_id: '00000000-0000-4000-8000-000000000000',
      p_category_id: '00000000-0000-4000-8000-000000000000',
      p_achieved_on: '2026-01-01',
      p_title: null,
      p_description: null,
    },
  ],
  ['delete_own_account', {}],
]

let failures = 0

function report(ok, label, detail) {
  if (!ok) failures += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`)
}

function describe(error) {
  return `${error.code ?? '?'} ${error.message ?? error}`
}

// 1. Auth settings ----------------------------------------------------------
try {
  const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
  const settings = await response.json()
  report(settings.external?.email === true, 'Auth: email provider enabled')
  report(settings.mailer_autoconfirm === false, 'Auth: email confirmation required', `mailer_autoconfirm=${settings.mailer_autoconfirm}`)
  report(settings.disable_signup === false, 'Auth: sign-ups enabled')
  report(settings.external?.anonymous_users === false, 'Auth: anonymous sign-ins disabled')
} catch (error) {
  report(false, 'Auth: settings endpoint reachable', String(error))
}

// 2. Tables exist and reject anonymous reads (RLS / privileges) -------------
for (const table of tables) {
  const { error } = await supabase.from(table).select('*').limit(1)
  if (!error) {
    report(false, `Table ${table}`, 'returned rows to an anonymous caller (expected RLS denial)')
  } else if (/does not exist|schema cache/i.test(error.message) || error.code === 'PGRST205') {
    report(false, `Table ${table}`, `not found: ${describe(error)}`)
  } else if (error.code === '42501' || error.code === 'PGRST301' || error.code === '42P01') {
    report(true, `Table ${table}`, `exists, anonymous access denied (${error.code})`)
  } else {
    // Any other structured PostgREST error still means the table exists.
    report(true, `Table ${table}`, `exists, refused: ${describe(error)}`)
  }
}

// 3. RPCs exist and refuse anonymous callers --------------------------------
for (const [name, args] of rpcs) {
  const { error } = await supabase.rpc(name, args)
  if (!error) {
    report(false, `RPC ${name}`, 'succeeded for an anonymous caller')
  } else if (error.code === 'PGRST202' || /could not find the function|does not exist/i.test(error.message)) {
    report(false, `RPC ${name}`, `not found: ${describe(error)}`)
  } else {
    report(true, `RPC ${name}`, `exists, refused: ${describe(error)}`)
  }
}

// 4. View exists and refuses anonymous reads --------------------------------
{
  const { error } = await supabase.from('timeline_items').select('*').limit(1)
  if (!error) report(false, 'View timeline_items', 'returned rows to an anonymous caller')
  else if (/does not exist|schema cache/i.test(error.message) || error.code === 'PGRST205') {
    report(false, 'View timeline_items', `not found: ${describe(error)}`)
  } else report(true, 'View timeline_items', `exists, refused: ${describe(error)}`)
}

// 5. Storage buckets exist and are private ----------------------------------
// RLS filters storage.objects for anonymous callers, so an existing empty
// bucket answers with an empty list (no error) while a missing bucket answers
// with "Bucket not found". The public-object route must refuse private buckets.
for (const bucket of ['lifelog-media', 'lifelog-avatars']) {
  const { data, error } = await supabase.storage.from(bucket).list('', { limit: 1 })
  if (error) {
    report(false, `Bucket ${bucket}`, `listing failed: ${describe(error)}`)
  } else if ((data ?? []).length > 0) {
    report(false, `Bucket ${bucket}`, `anonymous caller saw ${data.length} object(s)`)
  } else {
    report(true, `Bucket ${bucket}`, 'exists, no objects visible to anonymous callers')
  }

  const publicResponse = await fetch(`${url}/storage/v1/object/public/${bucket}/probe.txt`)
  let publicBody = ''
  try {
    publicBody = await publicResponse.text()
  } catch {
    // ignore
  }
  const isPrivate = publicResponse.status >= 400 || /not found/i.test(publicBody)
  report(isPrivate, `Bucket ${bucket} is private`, `public route answered ${publicResponse.status}`)
}

// 6. Anonymous sign-in must be impossible -----------------------------------
{
  const { error } = await supabase.auth.signInAnonymously()
  report(Boolean(error), 'Auth: anonymous sign-in refused', error ? describe(error) : 'unexpectedly succeeded')
}

console.log(failures === 0 ? '\nAll live backend checks passed.' : `\n${failures} check(s) failed.`)
process.exit(failures === 0 ? 0 : 1)
