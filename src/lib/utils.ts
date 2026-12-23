import { format, parseISO, isValid, differenceInCalendarDays } from 'date-fns'

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

/** Local calendar date as YYYY-MM-DD. Never use toISOString() for date-only values. */
export function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const parsed = parseISO(value)
  return isValid(parsed) ? parsed : null
}

export function formatDate(value: string | null | undefined, pattern = 'MMM d, yyyy'): string {
  const parsed = parseDate(value)
  return parsed ? format(parsed, pattern) : '—'
}

export function formatDateLong(value: string | null | undefined): string {
  return formatDate(value, 'EEEE, MMMM d, yyyy')
}

export function formatMonthYear(value: string | null | undefined): string {
  return formatDate(value, 'MMMM yyyy')
}

export function formatTimestamp(value: string | null | undefined): string {
  const parsed = parseDate(value)
  return parsed ? format(parsed, 'MMM d, yyyy · h:mm a') : '—'
}

export function yearOf(value: string): string {
  return value.slice(0, 4)
}

export function daysUntil(value: string | null | undefined): number | null {
  const parsed = parseDate(value)
  if (!parsed) return null
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return differenceInCalendarDays(parsed, today)
}

export function formatDueDate(value: string | null | undefined): string | null {
  const days = daysUntil(value)
  if (days === null) return null
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  if (days === -1) return '1 day overdue'
  if (days < 0) return `${Math.abs(days)} days overdue`
  if (days <= 30) return `Due in ${days} days`
  return `Due ${formatDate(value, 'MMM d, yyyy')}`
}

export function excerpt(text: string, length = 150): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length <= length) return normalized
  return `${normalized.slice(0, length).trimEnd()}…`
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'L'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`
}

/** Keep only same-origin application paths for post-login redirects. */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next) return fallback
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/auth')) return fallback
  return next
}

export function sanitizeFileName(name: string): string {
  const base = name.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()
  return base.slice(0, 120) || 'file'
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

export function groupByYear<T extends { eventDate: string }>(items: T[]): Array<{ year: string; items: T[] }> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const year = yearOf(item.eventDate)
    const list = groups.get(year)
    if (list) list.push(item)
    else groups.set(year, [item])
  }
  return [...groups.entries()].map(([year, yearItems]) => ({ year, items: yearItems }))
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
