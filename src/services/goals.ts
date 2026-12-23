import { getSupabase } from '@/lib/supabase'
import type { Goal, GoalHistoryEntry, GoalMilestone } from '@/types/domain'
import {
  mapCategory,
  mapGoal,
  mapHistory,
  mapMilestone,
  type CategoryRow,
  type GoalRow,
  type HistoryRow,
  type MilestoneRow,
} from './rows'

const GOAL_SELECT = `
  *,
  category:categories(*),
  milestones:goal_milestones(*)
`

interface GoalJoinRow extends GoalRow {
  category?: CategoryRow | null
  milestones?: MilestoneRow[] | null
}

function mapGoalWithRelations(
  row: GoalJoinRow,
  convertedByGoal?: Map<string, string>,
): Goal {
  const goal = mapGoal(row)
  goal.category = row.category ? mapCategory(row.category) : undefined
  goal.milestones = (row.milestones ?? [])
    .map(mapMilestone)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt))
  goal.convertedAchievementId = convertedByGoal?.get(goal.id) ?? null
  return goal
}

async function fetchConvertedAchievementMap(): Promise<Map<string, string>> {
  const { data, error } = await getSupabase()
    .from('achievements')
    .select('id,goal_id')
    .not('goal_id', 'is', null)
  if (error) throw error
  const map = new Map<string, string>()
  for (const row of (data ?? []) as Array<{ id: string; goal_id: string | null }>) {
    if (row.goal_id) map.set(row.goal_id, row.id)
  }
  return map
}

export async function fetchGoals(): Promise<Goal[]> {
  const supabase = getSupabase()
  const [{ data, error }, converted] = await Promise.all([
    supabase.from('goals').select(GOAL_SELECT).order('created_at', { ascending: false }),
    fetchConvertedAchievementMap(),
  ])
  if (error) throw error
  return ((data ?? []) as unknown as GoalJoinRow[]).map((row) => mapGoalWithRelations(row, converted))
}

export async function fetchActiveGoals(limit = 4): Promise<Goal[]> {
  const supabase = getSupabase()
  const [{ data, error }, converted] = await Promise.all([
    supabase
      .from('goals')
      .select(GOAL_SELECT)
      .eq('status', 'active')
      .order('target_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(limit),
    fetchConvertedAchievementMap(),
  ])
  if (error) throw error
  return ((data ?? []) as unknown as GoalJoinRow[]).map((row) => mapGoalWithRelations(row, converted))
}

export interface GoalDetail {
  goal: Goal
  history: GoalHistoryEntry[]
}

export async function fetchGoal(id: string): Promise<GoalDetail> {
  const supabase = getSupabase()
  const { data, error } = await supabase.from('goals').select(GOAL_SELECT).eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) {
    const notFound = new Error('Goal not found.') as Error & { code?: string }
    notFound.code = 'NOT_FOUND'
    throw notFound
  }

  const { data: converted, error: convertedError } = await supabase
    .from('achievements')
    .select('id')
    .eq('goal_id', id)
    .maybeSingle()
  if (convertedError) throw convertedError

  const convertedMap = new Map<string, string>()
  if (converted?.id) convertedMap.set(id, converted.id as string)

  const { data: history, error: historyError } = await supabase
    .from('goal_progress_history')
    .select('*')
    .eq('goal_id', id)
    .order('recorded_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(100)
  if (historyError) throw historyError

  return {
    goal: mapGoalWithRelations(data as unknown as GoalJoinRow, convertedMap),
    history: ((history ?? []) as HistoryRow[]).map(mapHistory),
  }
}

export interface GoalValues {
  title: string
  description: string
  categoryId: string | null
  targetDate: string | null
}

export interface NewMilestone {
  title: string
  dueDate: string | null
}

export async function createGoal(
  userId: string,
  values: GoalValues,
  milestones: NewMilestone[] = [],
): Promise<string> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('goals')
    .insert({
      user_id: userId,
      title: values.title.trim(),
      description: values.description.trim(),
      category_id: values.categoryId,
      target_date: values.targetDate,
    })
    .select('id')
    .single()
  if (error) throw error
  const goalId = data.id as string

  const cleanMilestones = milestones
    .map((m) => ({ title: m.title.trim(), dueDate: m.dueDate }))
    .filter((m) => m.title.length > 0)

  if (cleanMilestones.length > 0) {
    const { error: milestoneError } = await supabase.from('goal_milestones').insert(
      cleanMilestones.map((m, index) => ({
        goal_id: goalId,
        user_id: userId,
        title: m.title,
        due_date: m.dueDate,
        sort_order: (index + 1) * 10,
      })),
    )
    if (milestoneError) throw milestoneError
  }

  return goalId
}

export async function updateGoal(id: string, values: GoalValues): Promise<void> {
  const { error } = await getSupabase()
    .from('goals')
    .update({
      title: values.title.trim(),
      description: values.description.trim(),
      category_id: values.categoryId,
      target_date: values.targetDate,
    })
    .eq('id', id)
  if (error) throw error
}

export async function deleteGoal(id: string): Promise<void> {
  const { error } = await getSupabase().from('goals').delete().eq('id', id)
  if (error) throw error
}

export async function addMilestone(
  goalId: string,
  userId: string,
  input: { title: string; dueDate: string | null; sortOrder: number },
): Promise<GoalMilestone> {
  const { data, error } = await getSupabase()
    .from('goal_milestones')
    .insert({
      goal_id: goalId,
      user_id: userId,
      title: input.title.trim(),
      due_date: input.dueDate,
      sort_order: input.sortOrder,
    })
    .select('*')
    .single()
  if (error) throw error
  return mapMilestone(data as MilestoneRow)
}

export async function updateMilestone(
  id: string,
  input: { title: string; dueDate: string | null },
): Promise<void> {
  const { error } = await getSupabase()
    .from('goal_milestones')
    .update({ title: input.title.trim(), due_date: input.dueDate })
    .eq('id', id)
  if (error) throw error
}

export async function deleteMilestone(id: string): Promise<void> {
  const { error } = await getSupabase().from('goal_milestones').delete().eq('id', id)
  if (error) throw error
}

export async function setMilestoneCompleted(id: string, completed: boolean): Promise<void> {
  const { error } = await getSupabase().rpc('set_milestone_completed', {
    p_milestone_id: id,
    p_completed: completed,
  })
  if (error) throw error
}

export async function setGoalProgress(
  goalId: string,
  progress: number,
  note: string | null,
): Promise<void> {
  const { error } = await getSupabase().rpc('set_goal_progress', {
    p_goal_id: goalId,
    p_progress: Math.round(progress),
    p_note: note?.trim() ? note.trim() : null,
  })
  if (error) throw error
}

export async function completeGoal(goalId: string): Promise<void> {
  const { error } = await getSupabase().rpc('complete_goal', { p_goal_id: goalId })
  if (error) throw error
}

export async function reopenGoal(goalId: string): Promise<void> {
  const { error } = await getSupabase().rpc('reopen_goal', { p_goal_id: goalId })
  if (error) throw error
}

export async function setGoalArchived(goalId: string, archived: boolean): Promise<void> {
  const { error } = await getSupabase().rpc('set_goal_archived', {
    p_goal_id: goalId,
    p_archived: archived,
  })
  if (error) throw error
}

export async function convertGoalToAchievement(input: {
  goalId: string
  categoryId: string
  achievedOn: string
  title?: string
  description?: string
}): Promise<string> {
  const { data, error } = await getSupabase().rpc('convert_goal_to_achievement', {
    p_goal_id: input.goalId,
    p_category_id: input.categoryId,
    p_achieved_on: input.achievedOn,
    p_title: input.title?.trim() || null,
    p_description: input.description ?? null,
  })
  if (error) throw error
  return data as string
}
