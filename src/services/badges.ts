import { getSupabase } from '@/lib/supabase'
import type { Badge, MetricKey } from '@/types/domain'
import { mapBadge, type BadgeCatalogRow } from './rows'

export async function fetchBadgeCatalog(): Promise<Badge[]> {
  const { data, error } = await getSupabase().rpc('get_badge_catalog')
  if (error) throw error
  return ((data ?? []) as BadgeCatalogRow[]).map(mapBadge)
}

export interface CustomBadgeInput {
  name: string
  description: string
  icon: string
  color: string
  metric: MetricKey
  threshold: number
}

export async function createCustomBadge(userId: string, input: CustomBadgeInput): Promise<Badge> {
  const { data, error } = await getSupabase()
    .from('badge_definitions')
    .insert({
      user_id: userId,
      code: null,
      name: input.name.trim(),
      description: input.description.trim(),
      icon: input.icon,
      color: input.color,
      metric: input.metric,
      threshold: input.threshold,
      is_system: false,
    })
    .select('*')
    .single()
  if (error) throw error
  // Reload through the catalog RPC so earned state and current value are exact.
  const catalog = await fetchBadgeCatalog()
  const created = catalog.find((badge) => badge.id === data.id)
  if (created) return created
  return {
    id: data.id,
    userId: data.user_id,
    code: null,
    name: data.name,
    description: data.description ?? '',
    icon: data.icon,
    color: data.color,
    metric: data.metric as MetricKey,
    threshold: data.threshold,
    isSystem: false,
    earnedAt: null,
    currentValue: 0,
  }
}

export async function updateCustomBadge(id: string, input: CustomBadgeInput): Promise<void> {
  const { error } = await getSupabase()
    .from('badge_definitions')
    .update({
      name: input.name.trim(),
      description: input.description.trim(),
      icon: input.icon,
      color: input.color,
      metric: input.metric,
      threshold: input.threshold,
    })
    .eq('id', id)
  if (error) throw error
}

export async function deleteCustomBadge(id: string): Promise<void> {
  const { error } = await getSupabase().from('badge_definitions').delete().eq('id', id)
  if (error) throw error
}
