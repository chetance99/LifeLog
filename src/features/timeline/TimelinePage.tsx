import { useEffect, useMemo, useState } from 'react'
import {
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  IconButton,
  Input,
  InputGroup,
  NativeSelect,
  Text,
  VStack,
} from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  BookOpen,
  CalendarRange,
  Feather,
  Flag,
  LayoutGrid,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  SearchX,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import { Link as RouterLink, useSearchParams } from 'react-router-dom'
import {
  EmptyState,
  ErrorState,
  MutedDot,
  PageHeader,
  Pill,
  RouterBox,
  RouterSurface,
  Surface,
} from '@/components/ui/primitives'
import { CategoryChip } from '@/components/ui/EntityBits'
import { toast } from '@/components/ui/toaster'
import { useQuickAdd } from '@/features/quick-add/QuickAdd'
import { useCategories, usePinnedTimeline, useResolvedMediaByIds, useTimeline } from '@/hooks/queries'
import { useDebouncedValue } from '@/hooks/useUtility'
import { invalidateContent } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { formatDate, groupByYear } from '@/lib/utils'
import { setTimelineItemPinned, type TimelineFilters } from '@/services/timeline'
import type { TimelineItem, TimelineItemType } from '@/types/domain'
import { TimelineEventDetailDialog } from './TimelineEventDetailDialog'
import { TimelineEventDialog } from './TimelineEventDialog'

type TypeFilter = 'all' | TimelineItemType

const typeFilters: Array<{ value: TypeFilter; label: string; icon: typeof LayoutGrid }> = [
  { value: 'all', label: 'Everything', icon: LayoutGrid },
  { value: 'achievement', label: 'Achievements', icon: Trophy },
  { value: 'journal', label: 'Journal', icon: BookOpen },
  { value: 'life_event', label: 'Life events', icon: Sparkles },
]

function typeLabel(item: TimelineItem): string {
  if (item.itemType === 'achievement') return 'Achievement'
  if (item.itemType === 'journal') return 'Journal'
  return item.eventKind === 'milestone' ? 'Milestone' : 'Life event'
}

function TypeBadge({ item }: { item: Pick<TimelineItem, 'itemType' | 'eventKind'> }) {
  const label = typeLabel(item as TimelineItem)
  const Icon = item.itemType === 'achievement' ? Trophy : item.itemType === 'journal' ? BookOpen : item.eventKind === 'milestone' ? Flag : Sparkles
  const palette =
    item.itemType === 'achievement'
      ? { bg: 'teal.subtle', color: 'teal.fg' }
      : item.itemType === 'journal'
        ? { bg: 'blue.subtle', color: 'blue.fg' }
        : { bg: 'orange.subtle', color: 'orange.fg' }
  return (
    <Pill bg={palette.bg} color={palette.color}>
      <Icon size={12} aria-hidden="true" /> {label}
    </Pill>
  )
}

export function TimelinePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { openEvent } = useQuickAdd()

  const [type, setType] = useState<TypeFilter>('all')
  const [categoryId, setCategoryId] = useState('')
  const [search, setSearch] = useState('')
  const [pinnedOnly, setPinnedOnly] = useState(false)
  const [editEventId, setEditEventId] = useState<string | null>(null)
  const debouncedSearch = useDebouncedValue(search, 300)

  const eventParam = searchParams.get('event')
  const newParam = searchParams.get('new') === '1'

  // Deep links such as /timeline?new=1 (and draft resumes) open the new-moment dialog.
  useEffect(() => {
    if (!newParam) return
    openEvent(null)
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [newParam, searchParams, setSearchParams, openEvent])

  function closeEventParam() {
    if (!searchParams.has('event')) return
    const next = new URLSearchParams(searchParams)
    next.delete('event')
    setSearchParams(next, { replace: true })
  }

  function openEventParam(id: string) {
    const next = new URLSearchParams(searchParams)
    next.set('event', id)
    setSearchParams(next, { replace: true })
  }

  const filters = useMemo<TimelineFilters>(
    () => ({
      itemType: type,
      categoryId: categoryId || undefined,
      search: debouncedSearch,
      pinnedOnly,
    }),
    [type, categoryId, debouncedSearch, pinnedOnly],
  )

  const { data: categories = [] } = useCategories()
  const timeline = useTimeline(filters)
  const pinnedQuery = usePinnedTimeline()

  const items = useMemo(() => {
    const seen = new Set<string>()
    const out: TimelineItem[] = []
    for (const page of timeline.data?.pages ?? []) {
      for (const item of page.items) {
        const key = `${item.itemType}:${item.itemId}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push(item)
      }
    }
    return out
  }, [timeline.data])

  const pinned = pinnedQuery.data ?? []
  const hasFilters = Boolean(debouncedSearch.trim() || categoryId || pinnedOnly || type !== 'all')
  const showPinned = !hasFilters && pinned.length > 0
  const total = timeline.data?.pages[0]?.total ?? items.length
  const groups = useMemo(() => groupByYear(items), [items])

  const coverIds = useMemo(() => {
    const ids: Array<string | null> = []
    if (showPinned) for (const item of pinned) ids.push(item.coverMediaId)
    for (const item of items) ids.push(item.coverMediaId)
    return ids
  }, [items, pinned, showPinned])
  const covers = useResolvedMediaByIds(coverIds)

  const pinMutation = useMutation({
    mutationFn: (input: { itemType: TimelineItemType; itemId: string; pinned: boolean }) =>
      setTimelineItemPinned(input.itemType, input.itemId, input.pinned),
    onSuccess: async (_data, input) => {
      await invalidateContent(queryClient)
      toast.success(input.pinned ? 'Pinned to the top of your timeline' : 'Unpinned')
    },
    onError: (error) => toast.error('Could not update pin', getErrorMessage(error)),
  })

  function togglePin(item: TimelineItem) {
    pinMutation.mutate({ itemType: item.itemType, itemId: item.itemId, pinned: !item.isPinned })
  }

  function clearFilters() {
    setType('all')
    setCategoryId('')
    setSearch('')
    setPinnedOnly(false)
  }

  function startEditEvent(id: string) {
    closeEventParam()
    setEditEventId(id)
  }

  return (
    <>
      <PageHeader
        eyebrow="Timeline"
        title="Your story, year by year"
        description="Achievements, journal entries and life events gathered in one chronological thread — from your earliest entry to today."
        actions={
          <>
            <Button variant="outline" onClick={() => openEvent(null)}>
              <Sparkles size={16} /> Add life event
            </Button>
            <Button asChild colorPalette="teal">
              <RouterLink to="/achievements/new">
                <Plus size={16} /> Record achievement
              </RouterLink>
            </Button>
          </>
        }
      />

      {/* Filter bar */}
      <Surface p={{ base: '3', md: '4' }} mb="6">
        <VStack align="stretch" gap="3">
          <Flex gap="3" direction={{ base: 'column', md: 'row' }} align={{ base: 'stretch', md: 'center' }}>
            <InputGroup flex="1" startElement={<Search size={16} color="var(--chakra-colors-fg-subtle)" />} endElement={search ? (
              <IconButton variant="ghost" size="xs" aria-label="Clear search" onClick={() => setSearch('')} color="fg.subtle">
                <X size={14} />
              </IconButton>
            ) : undefined}>
              <Input
                placeholder="Search moments, stories and entries…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search timeline"
              />
            </InputGroup>
            <Flex gap="3">
              <NativeSelect.Root size="md" w={{ base: '100%', sm: '180px' }} flex={{ base: '1', sm: 'initial' }}>
                <NativeSelect.Field
                  aria-label="Filter timeline by category"
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                >
                  <option value="">All categories</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
              <Button
                variant={pinnedOnly ? 'solid' : 'outline'}
                colorPalette={pinnedOnly ? 'teal' : 'gray'}
                onClick={() => setPinnedOnly((value) => !value)}
                aria-pressed={pinnedOnly}
                flexShrink={0}
              >
                <Pin size={15} /> Pinned
              </Button>
            </Flex>
          </Flex>
          <Flex gap="2" wrap="wrap" role="group" aria-label="Filter by type">
            {typeFilters.map((option) => {
              const Icon = option.icon
              const active = type === option.value
              return (
                <Button
                  key={option.value}
                  size="sm"
                  borderRadius="full"
                  variant={active ? 'solid' : 'outline'}
                  colorPalette={active ? 'teal' : 'gray'}
                  onClick={() => setType(option.value)}
                  aria-pressed={active}
                >
                  <Icon size={14} /> {option.label}
                </Button>
              )
            })}
            {hasFilters ? (
              <Button size="sm" variant="ghost" color="fg.muted" onClick={clearFilters}>
                <X size={14} /> Clear
              </Button>
            ) : null}
          </Flex>
        </VStack>
      </Surface>

      {showPinned ? (
        <Box as="section" mb="9">
          <HStack gap="2" mb="3">
            <Pin size={15} color="var(--chakra-colors-orange-500)" aria-hidden="true" />
            <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.35rem">
              Pinned moments
            </Heading>
            <Text fontSize="sm" color="fg.subtle">
              · {pinned.length}
            </Text>
          </HStack>
          <Box className="ll-hscroll" mx="-1" px="1" pb="1">
            <HStack gap="3.5" align="stretch">
              {pinned.map((item) => {
                const coverUrl = item.coverMediaId ? covers.byId.get(item.coverMediaId)?.url : null
                const key = `${item.itemType}:${item.itemId}`
                const body = (
                  <>
                    <Box h="104px" bg="bg.muted" overflow="hidden" position="relative">
                      {coverUrl ? (
                        <img src={coverUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      ) : (
                        <Box
                          w="100%"
                          h="100%"
                          display="flex"
                          alignItems="center"
                          justifyContent="center"
                          css={{
                            background: item.categoryColor
                              ? `linear-gradient(135deg, ${item.categoryColor}33, ${item.categoryColor}0d)`
                              : 'linear-gradient(135deg, var(--chakra-colors-teal-100), var(--chakra-colors-orange-100))',
                          }}
                        >
                          {item.itemType === 'achievement' ? (
                            <Trophy size={24} color="var(--chakra-colors-teal-700)" aria-hidden="true" />
                          ) : item.itemType === 'journal' ? (
                            <BookOpen size={24} color="var(--chakra-colors-teal-700)" aria-hidden="true" />
                          ) : (
                            <Flag size={24} color="var(--chakra-colors-orange-600)" aria-hidden="true" />
                          )}
                        </Box>
                      )}
                    </Box>
                    <Box p="3">
                      <Text fontSize="xs" color="fg.subtle" mb="1">
                        {formatDate(item.eventDate)}
                      </Text>
                      <Text fontSize="sm" fontWeight="600" color="fg" lineClamp={2} lineHeight="1.35">
                        {item.title}
                      </Text>
                    </Box>
                  </>
                )
                return item.itemType === 'life_event' ? (
                  <Surface
                    key={key}
                    as="button"
                    onClick={() => openEventParam(item.itemId)}
                    w="220px"
                    flexShrink={0}
                    overflow="hidden"
                    textAlign="left"
                    className="ll-lift"
                  >
                    {body}
                  </Surface>
                ) : (
                  <RouterSurface
                    key={key}
                    to={item.itemType === 'achievement' ? `/achievements/${item.itemId}` : `/journal/${item.itemId}`}
                    w="220px"
                    flexShrink={0}
                    overflow="hidden"
                    className="ll-lift"
                    css={{ textDecoration: 'none' }}
                  >
                    {body}
                  </RouterSurface>
                )
              })}
            </HStack>
          </Box>
        </Box>
      ) : null}

      {timeline.isLoading ? (
        <TimelineSkeleton />
      ) : timeline.isError ? (
        <ErrorState
          title="Your timeline could not be loaded"
          description={getErrorMessage(timeline.error)}
          onRetry={() => void timeline.refetch()}
        />
      ) : items.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="No moments match these filters"
            description="Try a broader search, a different type or category, or clear the filters."
            action={
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={CalendarRange}
            title="Your timeline starts with a single moment"
            description="Record an achievement, write a journal entry, or add a life event. Everything you save appears here, grouped by year."
            action={
              <HStack gap="2.5" wrap="wrap" justify="center">
                <Button asChild colorPalette="teal" size="sm">
                  <RouterLink to="/achievements/new">
                    <Trophy size={15} /> Record an achievement
                  </RouterLink>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <RouterLink to="/journal/new">
                    <Feather size={15} /> Write a journal entry
                  </RouterLink>
                </Button>
                <Button variant="outline" size="sm" onClick={() => openEvent(null)}>
                  <Sparkles size={15} /> Add a life event
                </Button>
              </HStack>
            }
          />
        )
      ) : (
        <>
          {hasFilters ? (
            <Text fontSize="sm" color="fg.subtle" mb="5">
              {total} {total === 1 ? 'moment' : 'moments'} found · showing {items.length}
              {timeline.isFetching && !timeline.isFetchingNextPage ? ' · refreshing…' : ''}
            </Text>
          ) : null}

          {groups.map(({ year, items: yearItems }) => (
            <Box as="section" key={year} mb={{ base: '8', md: '10' }} aria-label={`Year ${year}`}>
              <HStack gap="4" mb="4" align="baseline">
                <Heading
                  as="h2"
                  fontFamily="heading"
                  fontWeight="500"
                  fontSize={{ base: '2rem', md: '2.6rem' }}
                  lineHeight="1"
                  letterSpacing="-0.02em"
                  color="fg"
                  fontVariantNumeric="tabular-nums"
                >
                  {year}
                </Heading>
                <Box flex="1" h="1px" bg="border" />
                <Text fontSize="xs" color="fg.subtle" flexShrink={0}>
                  {yearItems.length} {yearItems.length === 1 ? 'moment' : 'moments'}
                </Text>
              </HStack>

              <Box position="relative" pl={{ base: '6', md: '8' }}>
                <Box
                  position="absolute"
                  left={{ base: '5px', md: '7px' }}
                  top="10px"
                  bottom="10px"
                  w="1.5px"
                  bg="border"
                  borderRadius="full"
                  aria-hidden="true"
                />
                <VStack align="stretch" gap="3.5">
                  {yearItems.map((item) => {
                    const key = `${item.itemType}:${item.itemId}`
                    const coverUrl = item.coverMediaId ? (covers.byId.get(item.coverMediaId)?.url ?? null) : null
                    return (
                      <TimelineRow
                        key={key}
                        item={item}
                        coverUrl={coverUrl}
                        onOpenEvent={openEventParam}
                        onTogglePin={() => togglePin(item)}
                        pinPending={
                          pinMutation.isPending &&
                          pinMutation.variables?.itemType === item.itemType &&
                          pinMutation.variables?.itemId === item.itemId
                        }
                        onEditEvent={() => startEditEvent(item.itemId)}
                      />
                    )
                  })}
                </VStack>
              </Box>
            </Box>
          ))}

          <Flex justify="center" py="4">
            {timeline.hasNextPage ? (
              <Button
                variant="outline"
                onClick={() => void timeline.fetchNextPage()}
                loading={timeline.isFetchingNextPage}
                loadingText="Loading older moments…"
              >
                Load older moments
              </Button>
            ) : (
              <HStack gap="3" color="fg.subtle">
                <Box w="24px" h="1px" bg="border" />
                <Text fontSize="sm">You’ve reached the beginning of your story</Text>
                <Box w="24px" h="1px" bg="border" />
              </HStack>
            )}
          </Flex>
        </>
      )}

      <TimelineEventDetailDialog
        eventId={eventParam}
        onOpenChange={(open) => {
          if (!open) closeEventParam()
        }}
        onEdit={startEditEvent}
      />

      <TimelineEventDialog
        open={Boolean(editEventId)}
        onOpenChange={(open) => {
          if (!open) setEditEventId(null)
        }}
        eventId={editEventId}
      />
    </>
  )
}

function TimelineSkeleton() {
  return (
    <VStack align="stretch" gap="4" aria-label="Loading timeline" role="status">
      <Box h="44px" w="120px" bg="bg.muted" borderRadius="lg" className="ll-pulse" />
      {[0, 1, 2, 3].map((i) => (
        <Box key={i} h="132px" bg="bg.panel" borderWidth="1px" borderColor="border" borderRadius="2xl" ml={{ base: '6', md: '8' }} className="ll-pulse" />
      ))}
    </VStack>
  )
}

function TimelineRow({
  item,
  coverUrl,
  onOpenEvent,
  onTogglePin,
  pinPending,
  onEditEvent,
}: {
  item: TimelineItem
  coverUrl: string | null
  onOpenEvent: (id: string) => void
  onTogglePin: () => void
  pinPending: boolean
  onEditEvent: () => void
}) {
  const category =
    item.categoryId && item.categoryName
      ? {
          id: item.categoryId,
          name: item.categoryName,
          color: item.categoryColor ?? '#5F7A6E',
          icon: item.categoryIcon ?? 'sparkles',
        }
      : null

  const to = item.itemType === 'achievement' ? `/achievements/${item.itemId}` : item.itemType === 'journal' ? `/journal/${item.itemId}` : null

  const dotColor = item.itemType === 'achievement' ? 'teal.500' : item.itemType === 'journal' ? 'blue.400' : 'orange.400'

  return (
    <Box position="relative">
      {/* Rail marker */}
      <Box
        position="absolute"
        left={{ base: '-21px', md: '-29px' }}
        top="24px"
        w="11px"
        h="11px"
        borderRadius="full"
        bg={dotColor}
        borderWidth="2px"
        borderColor="bg"
        boxShadow="0 0 0 1px var(--chakra-colors-border)"
        aria-hidden="true"
      />

      <Surface overflow="hidden" className="ll-lift">
        <Flex direction="row" align="stretch">
          <Box flex="1" minW="0" p={{ base: '4', md: '5' }}>
            <HStack gap="2" wrap="wrap" mb="2.5">
              <TypeBadge item={item} />
              <HStack gap="1.5" fontSize="xs" color="fg.subtle">
                <Text as="span">{formatDate(item.eventDate, 'MMM d, yyyy')}</Text>
              </HStack>
              {item.isPinned ? (
                <Pill bg="orange.subtle" color="orange.fg">
                  <Pin size={11} /> Pinned
                </Pill>
              ) : null}
            </HStack>

            {to ? (
              <RouterBox to={to} css={{ textDecoration: 'none' }} display="block">
                <Text
                  fontFamily="heading"
                  fontSize={{ base: '1.3rem', md: '1.5rem' }}
                  fontWeight="500"
                  lineHeight="1.25"
                  letterSpacing="-0.01em"
                  color="fg"
                  _hover={{ color: 'teal.600' }}
                  _dark={{ _hover: { color: 'teal.300' } }}
                >
                  {item.title || 'Untitled entry'}
                </Text>
                {item.summary ? (
                  <Text fontSize="sm" color="fg.muted" mt="1.5" lineClamp={{ base: 3, md: 2 }} lineHeight="1.65">
                    {item.summary}
                  </Text>
                ) : null}
              </RouterBox>
            ) : (
              <Box
                as="button"
                onClick={() => onOpenEvent(item.itemId)}
                display="block"
                textAlign="left"
                w="100%"
                css={{ background: 'none' }}
              >
                <Text
                  fontFamily="heading"
                  fontSize={{ base: '1.3rem', md: '1.5rem' }}
                  fontWeight="500"
                  lineHeight="1.25"
                  letterSpacing="-0.01em"
                  color="fg"
                  _hover={{ color: 'teal.600' }}
                  _dark={{ _hover: { color: 'teal.300' } }}
                >
                  {item.title}
                </Text>
                {item.summary ? (
                  <Text fontSize="sm" color="fg.muted" mt="1.5" lineClamp={{ base: 3, md: 2 }} lineHeight="1.65">
                    {item.summary}
                  </Text>
                ) : null}
              </Box>
            )}

            <Flex align="center" justify="space-between" gap="2" mt="3.5" wrap="wrap">
              <HStack gap="2" wrap="wrap">
                {category ? <CategoryChip category={category} /> : null}
                {item.tags.length > 0 ? (
                  <HStack gap="1.5" fontSize="xs" color="fg.subtle">
                    {item.itemType === 'achievement' && category ? <MutedDot /> : null}
                    <Text as="span" truncate maxW="220px">
                      {item.tags.slice(0, 3).map((tag) => `#${tag}`).join(' ')}
                    </Text>
                  </HStack>
                ) : null}
              </HStack>

              <HStack gap="1">
                <Button asChild size="xs" variant="ghost" color="fg.muted">
                  {to ? (
                    <RouterLink to={to}>{item.itemType === 'achievement' ? 'View achievement' : 'Read entry'}</RouterLink>
                  ) : (
                    <button type="button" onClick={() => onOpenEvent(item.itemId)}>
                      Read moment
                    </button>
                  )}
                </Button>
                {item.itemType === 'life_event' ? (
                  <IconButton
                    aria-label={`Edit ${item.title}`}
                    title="Edit moment"
                    size="xs"
                    variant="ghost"
                    color="fg.subtle"
                    onClick={onEditEvent}
                  >
                    <Pencil size={13} />
                  </IconButton>
                ) : null}
                <IconButton
                  aria-label={item.isPinned ? `Unpin ${item.title}` : `Pin ${item.title}`}
                  title={item.isPinned ? 'Unpin from top' : 'Pin to top'}
                  size="xs"
                  variant="ghost"
                  color={item.isPinned ? 'orange.600' : 'fg.subtle'}
                  _dark={{ color: item.isPinned ? 'orange.300' : 'fg.subtle' }}
                  onClick={onTogglePin}
                  loading={pinPending}
                >
                  {item.isPinned ? <Pin size={14} fill="currentColor" /> : <PinOff size={14} />}
                </IconButton>
              </HStack>
            </Flex>
          </Box>

          {item.coverMediaId ? (
            <Box
              w={{ base: '92px', sm: '150px', md: '190px' }}
              flexShrink={0}
              bg="bg.muted"
              overflow="hidden"
              position="relative"
            >
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt=""
                  loading="lazy"
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              ) : (
                <Box w="100%" h="100%" bg="bg.muted" />
              )}
            </Box>
          ) : null}
        </Flex>
      </Surface>
    </Box>
  )
}
