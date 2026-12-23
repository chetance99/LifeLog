import { useMemo, useState } from 'react'
import {
  Box,
  Button,
  Flex,
  Input,
  InputGroup,
  NativeSelect,
  SimpleGrid,
  Text,
} from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Pin, PinOff, Plus, Search, SearchX, SlidersHorizontal, Trophy } from 'lucide-react'
import { Link as RouterLink } from 'react-router-dom'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pill,
  RouterBox,
  Surface,
} from '@/components/ui/primitives'
import { CategoryChip, EntityIcon, hexAlpha } from '@/components/ui/EntityBits'
import { SignedImage } from '@/components/media/SignedImage'
import { toast } from '@/components/ui/toaster'
import { useAchievements, useCategories } from '@/hooks/queries'
import { useDebouncedValue } from '@/hooks/useUtility'
import { invalidateContent } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { formatDate } from '@/lib/utils'
import { setAchievementPinned } from '@/services/achievements'
import type { Achievement } from '@/types/domain'
import { AchievementTabs } from './AchievementTabs'

type SortKey = 'newest' | 'oldest' | 'title'

export function AchievementsPage() {
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [sort, setSort] = useState<SortKey>('newest')
  const debouncedSearch = useDebouncedValue(search, 250)

  const { data: categories = [] } = useCategories()
  const filters = useMemo(
    () => ({ search: debouncedSearch, categoryId: categoryId || undefined, sort }),
    [debouncedSearch, categoryId, sort],
  )
  const query = useAchievements(filters)
  const achievements = query.data ?? []
  const hasFilters = Boolean(debouncedSearch.trim() || categoryId || sort !== 'newest')

  return (
    <>
      <PageHeader
        eyebrow="Achievements"
        title="Wins worth remembering"
        description="Every step forward you’ve taken the time to record. Big or small, it all counts."
        actions={
          <Button asChild colorPalette="teal" size="md">
            <RouterLink to="/achievements/new">
              <Plus size={17} /> Record achievement
            </RouterLink>
          </Button>
        }
      />

      <AchievementTabs active="achievements" />

      <Surface p={{ base: '3', md: '4' }} mb="6">
        <Flex gap="3" direction={{ base: 'column', md: 'row' }} align={{ base: 'stretch', md: 'center' }}>
          <InputGroup flex="1" startElement={<Search size={16} color="var(--chakra-colors-fg-subtle)" />}>
            <Input
              placeholder="Search titles and stories…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search achievements"
            />
          </InputGroup>
          <Flex gap="3" wrap="wrap">
            <NativeSelect.Root size="md" w={{ base: '100%', sm: '190px' }} flex={{ base: '1', sm: 'initial' }}>
              <NativeSelect.Field
                aria-label="Filter by category"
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
            <NativeSelect.Root size="md" w={{ base: '100%', sm: '150px' }} flex={{ base: '1', sm: 'initial' }}>
              <NativeSelect.Field
                aria-label="Sort achievements"
                value={sort}
                onChange={(event) => setSort(event.target.value as SortKey)}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="title">Title A–Z</option>
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          </Flex>
        </Flex>
      </Surface>

      {query.isLoading ? (
        <AchievementGridSkeleton />
      ) : query.isError ? (
        <ErrorState
          title="Achievements could not be loaded"
          description={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : achievements.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="Nothing matches those filters"
            description="Try a different search term, another category, or clear the filters to see everything."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('')
                  setCategoryId('')
                  setSort('newest')
                }}
              >
                <SlidersHorizontal size={14} /> Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Trophy}
            title="Your trophy shelf is waiting"
            description="Record your first achievement. Not sure what counts? Finishing a book, showing up for a hard week, learning a new skill — all of it."
            action={
              <Button asChild colorPalette="teal">
                <RouterLink to="/achievements/new">
                  <Plus size={16} /> Record an achievement
                </RouterLink>
              </Button>
            }
          />
        )
      ) : (
        <>
          <Text fontSize="sm" color="fg.subtle" mb="3">
            Showing {achievements.length} {achievements.length === 1 ? 'achievement' : 'achievements'}
            {!query.isPlaceholderData && query.isFetching ? ' · refreshing…' : ''}
          </Text>
          <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap={{ base: '4', md: '5' }}>
            {achievements.map((achievement) => (
              <AchievementListCard key={achievement.id} achievement={achievement} />
            ))}
          </SimpleGrid>
        </>
      )}
    </>
  )
}

export function AchievementGridSkeleton() {
  return (
    <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap={{ base: '4', md: '5' }} aria-label="Loading achievements" role="status">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Box key={i} bg="bg.panel" borderWidth="1px" borderColor="border" borderRadius="2xl" overflow="hidden" className="ll-pulse">
          <Box aspectRatio="16 / 9" bg="bg.muted" />
          <Box p="4">
            <Box h="18px" w="35%" bg="bg.muted" borderRadius="full" mb="3" />
            <Box h="22px" w="85%" bg="bg.muted" borderRadius="md" mb="2" />
            <Box h="14px" w="95%" bg="bg.subtle" borderRadius="md" mb="1.5" />
            <Box h="14px" w="65%" bg="bg.subtle" borderRadius="md" />
          </Box>
        </Box>
      ))}
    </SimpleGrid>
  )
}

function AchievementListCard({ achievement }: { achievement: Achievement }) {
  const queryClient = useQueryClient()
  const category = achievement.category
  const cover = achievement.media?.find((m) => m.id === achievement.coverMediaId) ?? achievement.media?.find((m) => m.kind === 'image')
  const extraCount = Math.max((achievement.media?.length ?? 0) - (cover ? 1 : 0), 0)

  const pinMutation = useMutation({
    mutationFn: (pinned: boolean) => setAchievementPinned(achievement.id, pinned),
    onSuccess: async (_data, pinned) => {
      await invalidateContent(queryClient)
      toast.success(pinned ? 'Pinned to the top of your timeline' : 'Unpinned', pinned ? 'Pinned items are highlighted on your timeline.' : undefined)
    },
    onError: (error) => toast.error('Could not update pin', getErrorMessage(error)),
  })

  return (
    <Surface overflow="hidden" position="relative" className="ll-lift" display="flex" flexDirection="column">
      <RouterBox
        to={`/achievements/${achievement.id}`}
        display="block"
        aspectRatio="16 / 9"
        bg="bg.muted"
        overflow="hidden"
        position="relative"
        css={{ textDecoration: 'none' }}
      >
        {cover ? (
          <SignedImage path={cover.storagePath} alt={achievement.title} />
        ) : (
          <Box
            w="100%"
            h="100%"
            display="flex"
            alignItems="center"
            justifyContent="center"
            css={{
              background: category
                ? `linear-gradient(135deg, ${hexAlpha(category.color, 0.24)}, ${hexAlpha(category.color, 0.05)})`
                : 'linear-gradient(135deg, var(--chakra-colors-teal-100), var(--chakra-colors-orange-100))',
            }}
          >
            <EntityIcon icon={category?.icon ?? 'trophy'} color={category?.color ?? '#2F5247'} size="lg" />
          </Box>
        )}
        {extraCount > 0 ? (
          <Box position="absolute" bottom="2.5" right="2.5">
            <Pill bg="blackAlpha.700" color="white">
              +{extraCount} more
            </Pill>
          </Box>
        ) : null}
      </RouterBox>

      <Box p="4" flex="1" display="flex" flexDirection="column">
        <Flex justify="space-between" align="center" gap="2" mb="2.5">
          {category ? <CategoryChip category={category} /> : <span />}
          <Button
            type="button"
            size="xs"
            variant="ghost"
            color={achievement.isPinned ? 'orange.600' : 'fg.subtle'}
            _dark={{ color: achievement.isPinned ? 'orange.300' : 'fg.subtle' }}
            px="2"
            onClick={() => pinMutation.mutate(!achievement.isPinned)}
            loading={pinMutation.isPending}
            aria-label={achievement.isPinned ? `Unpin ${achievement.title}` : `Pin ${achievement.title}`}
            title={achievement.isPinned ? 'Unpin from timeline' : 'Pin to timeline'}
          >
            {achievement.isPinned ? <Pin size={14} fill="currentColor" /> : <PinOff size={14} />}
          </Button>
        </Flex>

        <RouterBox
          to={`/achievements/${achievement.id}`}
          css={{ textDecoration: 'none' }}
          flex="1"
        >
          <Text
            fontFamily="heading"
            fontSize="1.3rem"
            fontWeight="500"
            lineHeight="1.25"
            letterSpacing="-0.01em"
            color="fg"
            lineClamp={2}
          >
            {achievement.title}
          </Text>
          <Text fontSize="sm" color="fg.muted" mt="1.5" lineClamp={3} lineHeight="1.6">
            {achievement.description || 'A moment worth remembering.'}
          </Text>
        </RouterBox>

        <Flex justify="space-between" align="center" gap="2" mt="4" pt="3" borderTopWidth="1px" borderColor="border.muted">
          <Text fontSize="xs" color="fg.subtle">
            {formatDate(achievement.achievedOn)}
            {achievement.quantity > 1 ? ` · ×${achievement.quantity}` : ''}
          </Text>
          <Button asChild size="xs" variant="ghost" color="fg.muted">
            <RouterLink to={`/achievements/${achievement.id}/edit`}>
              <Pencil size={12} /> Edit
            </RouterLink>
          </Button>
        </Flex>
      </Box>
    </Surface>
  )
}
