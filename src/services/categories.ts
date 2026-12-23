import { AppError, getSupabase } from '@/lib/supabase'
import type { AchievementTemplate, Category, CategoryMetricKey } from '@/types/domain'
import {
  mapCategory,
  mapTemplate,
  type CategoryRow,
  type TemplateRow,
} from './rows'

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await getSupabase()
    .from('categories')
    .select('*')
    .order('is_system', { ascending: false })
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })
  if (error) throw error
  return ((data ?? []) as CategoryRow[]).map(mapCategory)
}

export async function fetchTemplates(): Promise<AchievementTemplate[]> {
  const { data, error } = await getSupabase()
    .from('achievement_templates')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('title', { ascending: true })
  if (error) throw error
  return ((data ?? []) as TemplateRow[]).map(mapTemplate)
}

export interface CategoryInput {
  name: string
  color: string
  icon: string
  metricKey: CategoryMetricKey | null
}

export async function createCategory(userId: string, input: CategoryInput): Promise<Category> {
  const { data, error } = await getSupabase()
    .from('categories')
    .insert({
      user_id: userId,
      name: input.name.trim(),
      color: input.color,
      icon: input.icon,
      metric_key: input.metricKey,
      is_system: false,
      sort_order: 1000,
    })
    .select('*')
    .single()
  if (error) {
    if (error.code === '23505') {
      throw new AppError('DUPLICATE_CATEGORY', 'You already have a category with that name.')
    }
    throw error
  }
  return mapCategory(data as CategoryRow)
}

export async function updateCategory(id: string, input: CategoryInput): Promise<Category> {
  const { data, error } = await getSupabase()
    .from('categories')
    .update({
      name: input.name.trim(),
      color: input.color,
      icon: input.icon,
      metric_key: input.metricKey,
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) {
    if (error.code === '23505') {
      throw new AppError('DUPLICATE_CATEGORY', 'You already have a category with that name.')
    }
    throw error
  }
  return mapCategory(data as CategoryRow)
}

export async function deleteCategory(id: string): Promise<void> {
  const { error } = await getSupabase().from('categories').delete().eq('id', id)
  if (error) {
    if (error.code === '23503') {
      throw new AppError(
        'CATEGORY_IN_USE',
        'This category is still used by one or more achievements. Move or delete those achievements first.',
      )
    }
    throw error
  }
}
