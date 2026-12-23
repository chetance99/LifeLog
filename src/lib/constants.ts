import {
  Award,
  Baby,
  BadgeCheck,
  BadgeDollarSign,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Bookmark,
  Briefcase,
  CircleCheck,
  Compass,
  Dumbbell,
  Feather,
  Flag,
  FolderCheck,
  FolderOpen,
  GraduationCap,
  Handshake,
  Heart,
  House,
  Library,
  Lightbulb,
  LineChart,
  MapPin,
  Medal,
  Mic,
  Mountain,
  Palette,
  PiggyBank,
  Plane,
  Presentation,
  Quote,
  Repeat,
  Rocket,
  Sparkles,
  Sprout,
  Star,
  Target,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import type { CategoryMetricKey, MetricKey } from '@/types/domain'

export const ICON_MAP: Record<string, LucideIcon> = {
  'graduation-cap': GraduationCap,
  briefcase: Briefcase,
  sprout: Sprout,
  'piggy-bank': PiggyBank,
  dumbbell: Dumbbell,
  'book-open': BookOpen,
  plane: Plane,
  rocket: Rocket,
  heart: Heart,
  sparkles: Sparkles,
  'book-open-check': BookOpenCheck,
  presentation: Presentation,
  'trending-up': TrendingUp,
  'folder-check': FolderCheck,
  mic: Mic,
  repeat: Repeat,
  lightbulb: Lightbulb,
  mountain: Mountain,
  'circle-check': CircleCheck,
  'line-chart': LineChart,
  trophy: Trophy,
  medal: Medal,
  library: Library,
  bookmark: Bookmark,
  'map-pin': MapPin,
  compass: Compass,
  handshake: Handshake,
  'badge-dollar-sign': BadgeDollarSign,
  baby: Baby,
  home: House,
  feather: Feather,
  flag: Flag,
  target: Target,
  award: Award,
  'book-marked': BookMarked,
  quote: Quote,
  palette: Palette,
  'badge-check': BadgeCheck,
  'folder-open': FolderOpen,
  star: Star,
}

export function resolveIcon(name: string | null | undefined): LucideIcon {
  return (name && ICON_MAP[name]) || Sparkles
}

export const CATEGORY_ICON_CHOICES = [
  'sparkles',
  'sprout',
  'heart',
  'star',
  'book-open',
  'briefcase',
  'dumbbell',
  'plane',
  'rocket',
  'lightbulb',
  'trophy',
  'home',
  'palette',
  'mountain',
  'handshake',
  'flag',
]

export const BADGE_ICON_CHOICES = [
  'award',
  'trophy',
  'medal',
  'star',
  'sparkles',
  'book-open',
  'dumbbell',
  'briefcase',
  'plane',
  'lightbulb',
  'feather',
  'flag',
  'heart',
  'target',
  'rocket',
  'mountain',
]

export const CATEGORY_COLOR_CHOICES = [
  '#5B6C9E',
  '#8A6A4A',
  '#6B7F6E',
  '#A57B3E',
  '#B05E4E',
  '#7A5C8E',
  '#3F7F8C',
  '#B07A3B',
  '#B0627A',
  '#4F7A65',
  '#9B5B45',
  '#5D6B78',
]

export const METRIC_LABELS: Record<MetricKey, string> = {
  achievements_total: 'All achievements',
  reading_books: 'Books read',
  fitness_achievements: 'Fitness achievements',
  career_achievements: 'Career achievements',
  travel_achievements: 'Travel achievements',
  learning_achievements: 'Learning achievements',
  goals_completed: 'Goals completed',
  journal_entries: 'Journal entries',
}

export const METRIC_HINTS: Record<MetricKey, string> = {
  achievements_total: 'Counts every achievement you record.',
  reading_books: 'Adds up quantities from achievements in Reading categories.',
  fitness_achievements: 'Adds up quantities from achievements in Fitness categories.',
  career_achievements: 'Adds up quantities from achievements in Career categories.',
  travel_achievements: 'Adds up quantities from achievements in Travel categories.',
  learning_achievements: 'Adds up quantities from achievements in Education or learning categories.',
  goals_completed: 'Counts goals marked complete.',
  journal_entries: 'Counts journal entries you write.',
}

export const CATEGORY_METRIC_OPTIONS: Array<{ value: CategoryMetricKey; label: string }> = [
  { value: 'reading_books', label: 'Books read' },
  { value: 'fitness_achievements', label: 'Fitness achievements' },
  { value: 'career_achievements', label: 'Career achievements' },
  { value: 'travel_achievements', label: 'Travel achievements' },
  { value: 'learning_achievements', label: 'Learning achievements' },
]

export const CATEGORY_METRIC_LABELS: Record<CategoryMetricKey, string> = {
  reading_books: 'counts toward reading badges',
  fitness_achievements: 'counts toward fitness badges',
  career_achievements: 'counts toward career badges',
  travel_achievements: 'counts toward travel badges',
  learning_achievements: 'counts toward learning badges',
}

export const QUANTITY_LABELS: Record<CategoryMetricKey, { label: string; placeholder: string }> = {
  reading_books: { label: 'How many books?', placeholder: 'e.g. 1' },
  fitness_achievements: { label: 'How many sessions or achievements?', placeholder: 'e.g. 1' },
  career_achievements: { label: 'How many should this count as?', placeholder: 'e.g. 1' },
  travel_achievements: { label: 'How many trips or places?', placeholder: 'e.g. 1' },
  learning_achievements: { label: 'How many courses or achievements?', placeholder: 'e.g. 1' },
}

export const IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]

export const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]

export const IMAGE_MAX_BYTES = 8 * 1024 * 1024
export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
export const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MEDIA_ACCEPT = [...IMAGE_MIME_TYPES, ...DOCUMENT_MIME_TYPES].join(',')
export const IMAGE_ACCEPT = IMAGE_MIME_TYPES.join(',')

export const MAX_TAGS = 12
export const MAX_TAG_LENGTH = 28

export const TIMELINE_TYPE_LABELS = {
  achievement: 'Achievement',
  journal: 'Journal',
  life_event: 'Life event',
} as const

export const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]
