import type {
  Achievement,
  AchievementTemplate,
  Badge,
  Category,
  Goal,
  GoalHistoryEntry,
  GoalMilestone,
  JournalEntry,
  MediaAsset,
  MemoryCollection,
  NotificationPrefs,
  Profile,
  ThemePreference,
  TimelineEvent,
  TimelineItem,
} from '@/types/domain'

export interface ProfileRow {
  id: string
  display_name: string
  bio: string
  avatar_path: string | null
  theme: ThemePreference
  notification_prefs: Partial<NotificationPrefs> | null
  export_include_media: boolean
  created_at: string
  updated_at: string
}

export function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    displayName: row.display_name ?? '',
    bio: row.bio ?? '',
    avatarPath: row.avatar_path,
    theme: row.theme ?? 'system',
    notificationPrefs: {
      badgeAwards: row.notification_prefs?.badgeAwards ?? true,
      goalReminders: row.notification_prefs?.goalReminders ?? true,
      weeklyRecap: row.notification_prefs?.weeklyRecap ?? true,
    },
    exportIncludeMedia: row.export_include_media ?? true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface CategoryRow {
  id: string
  user_id: string | null
  name: string
  color: string
  icon: string
  metric_key: Category['metricKey']
  is_system: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export function mapCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    color: row.color,
    icon: row.icon,
    metricKey: row.metric_key,
    isSystem: row.is_system,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface TemplateRow {
  id: string
  category_id: string
  user_id: string | null
  title: string
  description: string
  icon: string
  is_system: boolean
  sort_order: number
}

export function mapTemplate(row: TemplateRow): AchievementTemplate {
  return {
    id: row.id,
    categoryId: row.category_id,
    userId: row.user_id,
    title: row.title,
    description: row.description,
    icon: row.icon,
    isSystem: row.is_system,
    sortOrder: row.sort_order,
  }
}

export interface CollectionRow {
  id: string
  user_id: string
  name: string
  color: string
  created_at: string
  updated_at: string
}

export function mapCollection(row: CollectionRow): MemoryCollection {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface MediaRow {
  id: string
  user_id: string
  collection_id: string | null
  storage_path: string
  file_name: string
  mime_type: string
  size_bytes: number
  kind: 'image' | 'document'
  width: number | null
  height: number | null
  caption: string
  taken_on: string | null
  created_at: string
  updated_at: string
}

export function mapMedia(row: MediaRow): MediaAsset {
  return {
    id: row.id,
    userId: row.user_id,
    collectionId: row.collection_id,
    storagePath: row.storage_path,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    kind: row.kind,
    width: row.width,
    height: row.height,
    caption: row.caption ?? '',
    takenOn: row.taken_on,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface AchievementRow {
  id: string
  user_id: string
  category_id: string
  template_id: string | null
  goal_id: string | null
  title: string
  description: string
  achieved_on: string
  quantity: number
  cover_media_id: string | null
  is_pinned: boolean
  pinned_at: string | null
  created_at: string
  updated_at: string
}

export function mapAchievement(row: AchievementRow): Achievement {
  return {
    id: row.id,
    userId: row.user_id,
    categoryId: row.category_id,
    templateId: row.template_id,
    goalId: row.goal_id,
    title: row.title,
    description: row.description ?? '',
    achievedOn: row.achieved_on,
    quantity: row.quantity,
    coverMediaId: row.cover_media_id,
    isPinned: row.is_pinned,
    pinnedAt: row.pinned_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface JournalRow {
  id: string
  user_id: string
  title: string
  content_json: Record<string, unknown>
  content_text: string
  entry_date: string
  cover_media_id: string | null
  is_pinned: boolean
  pinned_at: string | null
  created_at: string
  updated_at: string
}

export function mapJournal(row: JournalRow): JournalEntry {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    contentJson: row.content_json ?? { type: 'doc', content: [] },
    contentText: row.content_text ?? '',
    entryDate: row.entry_date,
    coverMediaId: row.cover_media_id,
    isPinned: row.is_pinned,
    pinnedAt: row.pinned_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface GoalRow {
  id: string
  user_id: string
  category_id: string | null
  title: string
  description: string
  target_date: string | null
  status: Goal['status']
  progress: number
  completed_at: string | null
  created_at: string
  updated_at: string
}

export function mapGoal(row: GoalRow): Goal {
  return {
    id: row.id,
    userId: row.user_id,
    categoryId: row.category_id,
    title: row.title,
    description: row.description ?? '',
    targetDate: row.target_date,
    status: row.status,
    progress: row.progress,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface MilestoneRow {
  id: string
  goal_id: string
  user_id: string
  title: string
  due_date: string | null
  is_completed: boolean
  completed_at: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

export function mapMilestone(row: MilestoneRow): GoalMilestone {
  return {
    id: row.id,
    goalId: row.goal_id,
    userId: row.user_id,
    title: row.title,
    dueDate: row.due_date,
    isCompleted: row.is_completed,
    completedAt: row.completed_at,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface HistoryRow {
  id: string
  goal_id: string
  user_id: string
  progress: number
  note: string
  recorded_at: string
}

export function mapHistory(row: HistoryRow): GoalHistoryEntry {
  return {
    id: row.id,
    goalId: row.goal_id,
    progress: row.progress,
    note: row.note,
    recordedAt: row.recorded_at,
  }
}

export interface BadgeCatalogRow {
  id: string
  user_id: string | null
  code: string | null
  name: string
  description: string
  icon: string
  color: string
  metric: Badge['metric']
  threshold: number
  is_system: boolean
  earned_at: string | null
  current_value: number
}

export function mapBadge(row: BadgeCatalogRow): Badge {
  return {
    id: row.id,
    userId: row.user_id,
    code: row.code,
    name: row.name,
    description: row.description ?? '',
    icon: row.icon,
    color: row.color,
    metric: row.metric,
    threshold: row.threshold,
    isSystem: row.is_system,
    earnedAt: row.earned_at,
    currentValue: Number(row.current_value ?? 0),
  }
}

export interface TimelineEventRow {
  id: string
  user_id: string
  title: string
  description: string
  event_date: string
  event_kind: TimelineEvent['eventKind']
  cover_media_id: string | null
  is_pinned: boolean
  pinned_at: string | null
  created_at: string
  updated_at: string
}

export function mapTimelineEvent(row: TimelineEventRow): TimelineEvent {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description ?? '',
    eventDate: row.event_date,
    eventKind: row.event_kind,
    coverMediaId: row.cover_media_id,
    isPinned: row.is_pinned,
    pinnedAt: row.pinned_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export interface TimelineItemRow {
  item_type: TimelineItem['itemType']
  item_id: string
  event_date: string
  title: string
  summary: string | null
  body_text: string | null
  cover_media_id: string | null
  is_pinned: boolean
  pinned_at: string | null
  created_at: string
  category_id: string | null
  category_name: string | null
  category_color: string | null
  category_icon: string | null
  tags: string[] | null
  event_kind: TimelineItem['eventKind']
}

export function mapTimelineItem(row: TimelineItemRow): TimelineItem {
  return {
    itemType: row.item_type,
    itemId: row.item_id,
    eventDate: row.event_date,
    title: row.title,
    summary: row.summary ?? '',
    bodyText: row.body_text ?? '',
    coverMediaId: row.cover_media_id,
    isPinned: row.is_pinned,
    pinnedAt: row.pinned_at,
    createdAt: row.created_at,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
    tags: row.tags ?? [],
    eventKind: row.event_kind,
  }
}

export interface MediaLinkRow {
  media_id: string
  sort_order: number
}
