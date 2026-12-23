import { useMemo, useState } from 'react'
import {
  Box,
  Button,
  Flex,
  HStack,
  Input,
  InputGroup,
  NativeSelect,
  SimpleGrid,
  Text,
} from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Feather, Pencil, Pin, PinOff, Plus, Search, SearchX, X } from 'lucide-react'
import { Link as RouterLink } from 'react-router-dom'
import {
  EmptyState,
  ErrorState,
  MutedDot,
  PageHeader,
  Pill,
  RouterBox,
  Surface,
} from '@/components/ui/primitives'
import { SignedImage } from '@/components/media/SignedImage'
import { toast } from '@/components/ui/toaster'
import { useJournalEntries, useUserTags } from '@/hooks/queries'
import { useDebouncedValue } from '@/hooks/useUtility'
import { invalidateContent } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { excerpt, formatDate } from '@/lib/utils'
import { setJournalPinned, type JournalFilters } from '@/services/journal'
import type { JournalEntry } from '@/types/domain'

type SortKey = NonNullable<JournalFilters['sort']>

export function JournalListPage() {
  const [search, setSearch] = useState('')
  const [tag, setTag] = useState('')
  const [sort, setSort] = useState<SortKey>('newest')
  const [pinnedOnly, setPinnedOnly] = useState(false)
  const debouncedSearch = useDebouncedValue(search, 250)

  const { data: allTags = [] } = useUserTags()
  const filters = useMemo<JournalFilters>(
    () => ({ search: debouncedSearch, tag: tag || undefined, sort }),
    [debouncedSearch, tag, sort],
  )
  const query = useJournalEntries(filters)
  const entries = useMemo(() => {
    const list = query.data ?? []
    return pinnedOnly ? list.filter((entry) => entry.isPinned) : list
  }, [query.data, pinnedOnly])

  const hasFilters = Boolean(debouncedSearch.trim() || tag || pinnedOnly || sort !== 'newest')
  const pinnedCount = (query.data ?? []).filter((entry) => entry.isPinned).length

  function clearFilters() {
    setSearch('')
    setTag('')
    setSort('newest')
    setPinnedOnly(false)
  }

  return (
    <>
      <PageHeader
        eyebrow="Journal"
        title="Notes to your future self"
        description="Reflections, small observations and the stories behind your wins. Write as often or as little as you like."
        actions={
          <Button asChild colorPalette="teal" size="md">
            <RouterLink to="/journal/new">
              <Plus size={17} /> Write an entry
            </RouterLink>
          </Button>
        }
      />

      <Surface p={{ base: '3', md: '4' }} mb="6">
        <Flex gap="3" direction={{ base: 'column', md: 'row' }} align={{ base: 'stretch', md: 'center' }}>
          <InputGroup
            flex="1"
            startElement={<Search size={16} color="var(--chakra-colors-fg-subtle)" />}
            endElement={
              search ? (
                <Button variant="ghost" size="xs" px="1.5" color="fg.subtle" onClick={() => setSearch('')} aria-label="Clear search">
                  <X size={14} />
                </Button>
              ) : undefined
            }
          >
            <Input
              placeholder="Search titles and text…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search journal entries"
            />
          </InputGroup>
          <Flex gap="3" wrap="wrap">
            <NativeSelect.Root size="md" w={{ base: '100%', sm: '160px' }} flex={{ base: '1', sm: 'initial' }}>
              <NativeSelect.Field aria-label="Filter by tag" value={tag} onChange={(event) => setTag(event.target.value)}>
                <option value="">All tags</option>
                {allTags.map((item) => (
                  <option key={item} value={item}>
                    #{item}
                  </option>
                ))}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
            <NativeSelect.Root size="md" w={{ base: '100%', sm: '150px' }} flex={{ base: '1', sm: 'initial' }}>
              <NativeSelect.Field aria-label="Sort journal entries" value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="title">Title A–Z</option>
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
              <Pin size={15} /> Pinned{pinnedCount > 0 ? ` (${pinnedCount})` : ''}
            </Button>
          </Flex>
        </Flex>
      </Surface>

      {query.isLoading ? (
        <JournalListSkeleton />
      ) : query.isError ? (
        <ErrorState
          title="Your journal could not be loaded"
          description={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : entries.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="No entries match"
            description={
              pinnedOnly && !debouncedSearch.trim() && !tag
                ? 'Nothing is pinned yet. Open an entry and choose Pin to keep it close at hand.'
                : 'Try a different search term or tag, or clear the filters to see every entry.'
            }
            action={
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Feather}
            title="Your first page is blank — in a good way"
            description="What made today memorable? What are you proud of, worried about, or grateful for? A couple of sentences is a beautiful start."
            action={
              <Button asChild colorPalette="teal">
                <RouterLink to="/journal/new">
                  <Feather size={16} /> Write your first entry
                </RouterLink>
              </Button>
            }
          />
        )
      ) : (
        <>
          <Text fontSize="sm" color="fg.subtle" mb="3">
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            {query.isFetching && !query.isPlaceholderData ? ' · refreshing…' : ''}
          </Text>
          <SimpleGrid columns={{ base: 1, lg: 2 }} gap={{ base: '4', md: '5' }}>
            {entries.map((entry) => (
              <JournalCard key={entry.id} entry={entry} />
            ))}
          </SimpleGrid>
        </>
      )}
    </>
  )
}

function JournalListSkeleton() {
  return (
    <SimpleGrid columns={{ base: 1, lg: 2 }} gap="5" aria-label="Loading journal entries" role="status">
      {[0, 1, 2, 3].map((i) => (
        <Box key={i} bg="bg.panel" borderWidth="1px" borderColor="border" borderRadius="2xl" overflow="hidden" className="ll-pulse">
          <Box aspectRatio="16 / 8" bg="bg.muted" />
          <Box p="5">
            <Box h="14px" w="30%" bg="bg.muted" borderRadius="full" mb="3" />
            <Box h="24px" w="80%" bg="bg.muted" borderRadius="md" mb="2.5" />
            <Box h="14px" w="100%" bg="bg.subtle" borderRadius="md" mb="1.5" />
            <Box h="14px" w="70%" bg="bg.subtle" borderRadius="md" />
          </Box>
        </Box>
      ))}
    </SimpleGrid>
  )
}

function JournalCard({ entry }: { entry: JournalEntry }) {
  const queryClient = useQueryClient()
  const images = (entry.media ?? []).filter((m) => m.kind === 'image')
  const cover = images.find((m) => m.id === entry.coverMediaId) ?? images[0] ?? null
  const linked = entry.linkedAchievements ?? []

  const pinMutation = useMutation({
    mutationFn: (pinned: boolean) => setJournalPinned(entry.id, pinned),
    onSuccess: async (_data, pinned) => {
      await invalidateContent(queryClient)
      toast.success(pinned ? 'Pinned to the top of your timeline' : 'Unpinned')
    },
    onError: (error) => toast.error('Could not update pin', getErrorMessage(error)),
  })

  return (
    <Surface overflow="hidden" display="flex" flexDirection="column" className="ll-lift">
      <RouterBox to={`/journal/${entry.id}`} display="block" css={{ textDecoration: 'none' }} flex="1">
        {cover ? (
          <Box aspectRatio="16 / 8" bg="bg.muted" overflow="hidden">
            <SignedImage path={cover.storagePath} alt={entry.title} />
          </Box>
        ) : null}
        <Box p={{ base: '4', md: '5' }} pb="3">
          <HStack gap="2" mb="2" fontSize="xs" color="fg.subtle" wrap="wrap">
            <Text as="span" fontWeight="500">
              {formatDate(entry.entryDate, 'MMMM d, yyyy')}
            </Text>
            {entry.isPinned ? (
              <Pill bg="orange.subtle" color="orange.fg">
                <Pin size={11} /> Pinned
              </Pill>
            ) : null}
            {images.length > 1 ? (
              <>
                <MutedDot />
                <Text as="span">
                  {images.length} photos
                </Text>
              </>
            ) : null}
          </HStack>
          <Text
            fontFamily="heading"
            fontSize={{ base: '1.4rem', md: '1.6rem' }}
            fontWeight="500"
            lineHeight="1.22"
            letterSpacing="-0.012em"
            color="fg"
            lineClamp={2}
          >
            {entry.title || 'Untitled entry'}
          </Text>
          <Text fontSize="sm" color="fg.muted" mt="2" lineClamp={3} lineHeight="1.7">
            {excerpt(entry.contentText || 'No text in this entry.', 180)}
          </Text>

          {(entry.tags?.length ?? 0) > 0 || linked.length > 0 ? (
            <Flex gap="2" mt="3.5" wrap="wrap" align="center">
              {linked.slice(0, 1).map((achievement) => (
                <Pill key={achievement.id} bg="teal.subtle" color="teal.fg">
                  <BookOpen size={11} /> {achievement.title}
                </Pill>
              ))}
              {(entry.tags ?? []).slice(0, 4).map((tag) => (
                <Text key={tag} as="span" fontSize="xs" color="fg.subtle" fontWeight="500">
                  #{tag}
                </Text>
              ))}
              {(entry.tags?.length ?? 0) > 4 ? (
                <Text as="span" fontSize="xs" color="fg.subtle">
                  +{(entry.tags?.length ?? 0) - 4}
                </Text>
              ) : null}
            </Flex>
          ) : null}
        </Box>
      </RouterBox>

      <Flex align="center" justify="space-between" px={{ base: '4', md: '5' }} py="2.5" borderTopWidth="1px" borderColor="border.muted">
        <Button asChild size="xs" variant="ghost" color="teal.600" _dark={{ color: 'teal.300' }}>
          <RouterLink to={`/journal/${entry.id}`}>Read entry</RouterLink>
        </Button>
        <Flex gap="1" align="center">
          <Button
            size="xs"
            variant="ghost"
            color={entry.isPinned ? 'orange.600' : 'fg.muted'}
            _dark={{ color: entry.isPinned ? 'orange.300' : 'fg.muted' }}
            onClick={() => pinMutation.mutate(!entry.isPinned)}
            loading={pinMutation.isPending}
            aria-label={entry.isPinned ? `Unpin ${entry.title}` : `Pin ${entry.title}`}
          >
            {entry.isPinned ? <Pin size={13} fill="currentColor" /> : <PinOff size={13} />}
            {entry.isPinned ? 'Unpin' : 'Pin'}
          </Button>
          <Button asChild size="xs" variant="ghost" color="fg.muted" aria-label={`Edit ${entry.title}`}>
            <RouterLink to={`/journal/${entry.id}/edit`}>
              <Pencil size={13} /> Edit
            </RouterLink>
          </Button>
        </Flex>
      </Flex>
    </Surface>
  )
}
