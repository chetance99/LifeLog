import { addDays, format } from 'date-fns'
import { describe, expect, it } from 'vitest'
import {
  clamp,
  excerpt,
  extensionOf,
  formatBytes,
  formatDate,
  formatDueDate,
  groupByYear,
  initials,
  parseDate,
  pluralize,
  safeNextPath,
  sanitizeFileName,
  todayIso,
} from './utils'

function isoRelativeToToday(days: number): string {
  return format(addDays(new Date(), days), 'yyyy-MM-dd')
}

describe('date helpers', () => {
  it('formats a date-only string without timezone drift', () => {
    expect(formatDate('2024-03-05', 'MMM d, yyyy')).toBe('Mar 5, 2024')
    expect(formatDate('1999-12-31')).toBe('Dec 31, 1999')
  })

  it('returns an em dash for missing or invalid dates', () => {
    expect(formatDate(null)).toBe('—')
    expect(formatDate('not-a-date')).toBe('—')
    expect(parseDate('')).toBeNull()
    expect(parseDate('2024-02-30')).toBeNull()
  })

  it('produces a local YYYY-MM-DD date for today', () => {
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(todayIso()).toBe(format(new Date(), 'yyyy-MM-dd'))
  })

  it('describes due dates relative to today', () => {
    expect(formatDueDate(isoRelativeToToday(0))).toBe('Due today')
    expect(formatDueDate(isoRelativeToToday(1))).toBe('Due tomorrow')
    expect(formatDueDate(isoRelativeToToday(-1))).toBe('1 day overdue')
    expect(formatDueDate(isoRelativeToToday(-5))).toBe('5 days overdue')
    expect(formatDueDate(isoRelativeToToday(12))).toBe('Due in 12 days')
    expect(formatDueDate(isoRelativeToToday(200))).toBe(
      `Due ${format(addDays(new Date(), 200), 'MMM d, yyyy')}`,
    )
    expect(formatDueDate(null)).toBeNull()
  })
})

describe('text helpers', () => {
  it('builds excerpts on word boundaries with an ellipsis', () => {
    const long = 'One two three four five six seven eight nine ten eleven twelve'
    const result = excerpt(long, 20)
    expect(result.endsWith('…')).toBe(true)
    expect(result.length).toBeLessThanOrEqual(21)
    expect(excerpt('  short   text  ')).toBe('short text')
  })

  it('derives initials from names', () => {
    expect(initials('Maya Lin')).toBe('ML')
    expect(initials('  ada  ')).toBe('AD')
    expect(initials('Prince')).toBe('PR')
    expect(initials('')).toBe('L')
  })

  it('pluralizes with an explicit plural', () => {
    expect(pluralize(1, 'entry')).toBe('1 entry')
    expect(pluralize(2, 'entry', 'entries')).toBe('2 entries')
  })

  it('formats byte counts', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })

  it('sanitises file names and reads extensions', () => {
    expect(sanitizeFileName('a/b:c*d?.png')).toBe('a-b-c-d-.png')
    expect(sanitizeFileName('   ')).toBe('file')
    expect(extensionOf('photo.JPG')).toBe('jpg')
    expect(extensionOf('no-dot')).toBe('')
  })

  it('clamps numbers', () => {
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(-2, 0, 10)).toBe(0)
    expect(clamp(99, 0, 10)).toBe(10)
  })
})

describe('safeNextPath', () => {
  it('keeps same-origin app paths', () => {
    expect(safeNextPath('/timeline?event=123')).toBe('/timeline?event=123')
    expect(safeNextPath('/goals')).toBe('/goals')
  })

  it('rejects external, protocol-relative, auth and empty targets', () => {
    expect(safeNextPath('https://evil.example')).toBe('/')
    expect(safeNextPath('//evil.example/path')).toBe('/')
    expect(safeNextPath('/auth/sign-in')).toBe('/')
    expect(safeNextPath(null)).toBe('/')
    expect(safeNextPath('', '/fallback')).toBe('/fallback')
  })
})

describe('groupByYear', () => {
  it('groups items by year in the order the years first appear', () => {
    const items = [
      { eventDate: '2024-05-01', title: 'a' },
      { eventDate: '2023-01-10', title: 'b' },
      { eventDate: '2024-11-20', title: 'c' },
      { eventDate: '2023-12-31', title: 'd' },
    ]
    const groups = groupByYear(items)
    expect(groups.map((group) => group.year)).toEqual(['2024', '2023'])
    expect(groups[0].items.map((item) => item.title)).toEqual(['a', 'c'])
    expect(groups[1].items.map((item) => item.title)).toEqual(['b', 'd'])
  })

  it('returns an empty list for no items', () => {
    expect(groupByYear([])).toEqual([])
  })
})
