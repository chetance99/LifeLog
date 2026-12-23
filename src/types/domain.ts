export type ThemePreference = 'system' | 'light' | 'dark'

export interface NotificationPrefs {
  badgeAwards: boolean
  goalReminders: boolean
  weeklyRecap: boolean
}

export interface Profile {
  id: string
  displayName: string
  bio: string
  avatarPath: string | null
  theme: ThemePreference
  notificationPrefs: NotificationPrefs
  exportIncludeMedia: boolean
  createdAt: string
  updatedAt: string
}

export type MetricKey =
  | 'achievements_total'
  | 'reading_books'
  | 'fitness_achievements'
  | 'career_achievements'
  | 'travel_achievements'
  | 'learning_achievements'
  | 'goals_completed'
  | 'journal_entries'

export type CategoryMetricKey = Exclude<
  MetricKey,
  'achievements_total' | 'goals_completed' | 'journal_entries'
>

export interface Category {
  id: string
  userId: string | null
  name: string
  color: string
  icon: string
  metricKey: CategoryMetricKey | null
  isSystem: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface AchievementTemplate {
  id: string
  categoryId: string
  userId: string | null
  title: string
  description: string
  icon: string
  isSystem: boolean
  sortOrder: number
}

export interface MemoryCollection {
  id: string
  userId: string
  name: string
  color: string
  createdAt: string
  updatedAt: string
}

export interface MediaAsset {
  id: string
  userId: string
  collectionId: string | null
  storagePath: string
  fileName: string
  mimeType: string
  sizeBytes: number
  kind: 'image' | 'document'
  width: number | null
  height: number | null
  caption: string
  takenOn: string | null
  createdAt: string
  updatedAt: string
}

export interface MediaLink {
  mediaId: string
  sortOrder: number
}

export interface JournalLink {
  id: string
  title: string
  entryDate: string
}

export interface Achievement {
  id: string
  userId: string
  categoryId: string
  templateId: string | null
  goalId: string | null
  title: string
  description: string
  achievedOn: string
  quantity: number
  coverMediaId: string | null
  isPinned: boolean
  pinnedAt: string | null
  createdAt: string
  updatedAt: string
  category?: Category
  media?: MediaAsset[]
  linkedJournals?: JournalLink[]
}

export interface AchievementInput {
  categoryId: string
  templateId?: string | null
  title: string
  description: string
  achievedOn: string
  quantity: number
  coverMediaId?: string | null
}

export type TimelineItemType = 'achievement' | 'journal' | 'life_event'

export interface TimelineItem {
  itemType: TimelineItemType
  itemId: string
  eventDate: string
  title: string
  summary: string
  bodyText: string
  coverMediaId: string | null
  isPinned: boolean
  pinnedAt: string | null
  createdAt: string
  categoryId: string | null
  categoryName: string | null
  categoryColor: string | null
  categoryIcon: string | null
  tags: string[]
  eventKind: 'life_event' | 'milestone' | null
}

export interface TimelineEvent {
  id: string
  userId: string
  title: string
  description: string
  eventDate: string
  eventKind: 'life_event' | 'milestone'
  coverMediaId: string | null
  isPinned: boolean
  pinnedAt: string | null
  createdAt: string
  updatedAt: string
  media?: MediaAsset[]
}

export interface JournalEntry {
  id: string
  userId: string
  title: string
  contentJson: Record<string, unknown>
  contentText: string
  entryDate: string
  coverMediaId: string | null
  isPinned: boolean
  pinnedAt: string | null
  createdAt: string
  updatedAt: string
  tags?: string[]
  media?: MediaAsset[]
  linkedAchievements?: Achievement[]
}

export interface Goal {
  id: string
  userId: string
  categoryId: string | null
  title: string
  description: string
  targetDate: string | null
  status: 'active' | 'completed' | 'archived'
  progress: number
  completedAt: string | null
  createdAt: string
  updatedAt: string
  milestones?: GoalMilestone[]
  convertedAchievementId?: string | null
  category?: Category
}

export interface GoalMilestone {
  id: string
  goalId: string
  userId: string
  title: string
  dueDate: string | null
  isCompleted: boolean
  completedAt: string | null
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface GoalHistoryEntry {
  id: string
  goalId: string
  progress: number
  note: string
  recordedAt: string
}

export interface Badge {
  id: string
  userId: string | null
  code: string | null
  name: string
  description: string
  icon: string
  color: string
  metric: MetricKey
  threshold: number
  isSystem: boolean
  earnedAt: string | null
  currentValue: number
}

export interface DashboardData {
  achievementsCount: number
  activeGoalsCount: number
  completedGoalsCount: number
  journalCount: number
  badgesCount: number
  weeklyAchievementsCount: number
  weeklyJournalCount: number
  recentAchievements: Achievement[]
  recentJournal: JournalEntry[]
  activeGoals: Goal[]
  recentMilestones: TimelineEvent[]
  dueGoals: Goal[]
}
