import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Flex,
  HStack,
  Progress,
  SimpleGrid,
  Text,
} from '@chakra-ui/react'
import { Archive, CheckCircle2, Plus, Target, Trophy } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import {
  EmptyState,
  ErrorState,
  MutedDot,
  PageHeader,
  Pill,
  RouterBox,
  Surface,
} from '@/components/ui/primitives'
import { EntityIcon } from '@/components/ui/EntityBits'
import { useQuickAdd } from '@/features/quick-add/QuickAdd'
import { useGoals } from '@/hooks/queries'
import { getErrorMessage } from '@/lib/supabase'
import { formatDate, formatDueDate } from '@/lib/utils'
import type { Goal } from '@/types/domain'

type GoalTab = 'active' | 'completed' | 'archived'

const TAB_META: Record<GoalTab, { label: string; icon: typeof Target; emptyTitle: string; emptyBody: string }> = {
  active: {
    label: 'In progress',
    icon: Target,
    emptyTitle: 'No goals in progress',
    emptyBody: 'Set yourself something to aim for — big or small — and break it into milestones you can tick off.',
  },
  completed: {
    label: 'Completed',
    icon: CheckCircle2,
    emptyTitle: 'No completed goals yet',
    emptyBody: 'When you finish a goal it will land here. From there you can turn it into an achievement for your story.',
  },
  archived: {
    label: 'Archived',
    icon: Archive,
    emptyTitle: 'Nothing archived',
    emptyBody: 'Goals you set aside live here. You can restore an archived goal at any time.',
  },
}

function sortGoals(goals: Goal[], tab: GoalTab): Goal[] {
  const list = goals.filter((goal) => goal.status === tab)
  if (tab === 'active') {
    return list.sort((a, b) => {
      if (a.targetDate && b.targetDate && a.targetDate !== b.targetDate) return a.targetDate.localeCompare(b.targetDate)
      if (a.targetDate && !b.targetDate) return -1
      if (!a.targetDate && b.targetDate) return 1
      return b.createdAt.localeCompare(a.createdAt)
    })
  }
  if (tab === 'completed') {
    return list.sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt))
  }
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function GoalsPage() {
  const query = useGoals()
  const [searchParams, setSearchParams] = useSearchParams()
  const { openGoal } = useQuickAdd()
  const [tab, setTab] = useState<GoalTab>('active')
  const openedNewRef = useRef(false)

  // `/goals?new=1` opens the create dialog (also used from saved local drafts).
  const wantsNew = searchParams.get('new') === '1'
  useEffect(() => {
    if (!wantsNew || openedNewRef.current) return
    openedNewRef.current = true
    openGoal(null)
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
    const timer = window.setTimeout(() => {
      openedNewRef.current = false
    }, 400)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsNew])

  const goals = useMemo(() => query.data ?? [], [query.data])
  const counts = useMemo(
    () => ({
      active: goals.filter((g) => g.status === 'active').length,
      completed: goals.filter((g) => g.status === 'completed').length,
      archived: goals.filter((g) => g.status === 'archived').length,
    }),
    [goals],
  )
  const visible = useMemo(() => sortGoals(goals, tab), [goals, tab])

  // If the current tab is empty but another has goals, fall back to it on first load.
  const pickedDefaultRef = useRef(false)
  useEffect(() => {
    if (pickedDefaultRef.current || !query.data) return
    pickedDefaultRef.current = true
    if (counts.active === 0 && counts.completed > 0) setTab('completed')
  }, [query.data, counts])

  const meta = TAB_META[tab]
  const total = goals.length

  return (
    <>
      <PageHeader
        eyebrow="Goals"
        title="Where you’re headed"
        description="The things you’re working toward, broken into steps you can actually take. Progress you log here feeds your timeline and insights."
        actions={
          <Button colorPalette="teal" size="md" onClick={() => openGoal(null)}>
            <Plus size={17} /> New goal
          </Button>
        }
      />

      {query.isLoading ? (
        <GoalGridSkeleton />
      ) : query.isError ? (
        <ErrorState
          title="Your goals could not be loaded"
          description={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : total === 0 ? (
        <EmptyState
          icon={Target}
          title="What would make this year feel like yours?"
          description="A goal can be anything you want to move toward: a fitness target, a savings cushion, a creative project, a habit. Add milestones to make it feel doable."
          action={
            <Button colorPalette="teal" onClick={() => openGoal(null)}>
              <Plus size={16} /> Create your first goal
            </Button>
          }
        />
      ) : (
        <>
          <Flex
            as="nav"
            aria-label="Goal status"
            gap="1"
            p="1"
            mb="6"
            bg="bg.muted"
            borderRadius="xl"
            borderWidth="1px"
            borderColor="border.muted"
            w={{ base: '100%', sm: 'fit-content' }}
            overflowX="auto"
          >
            {(Object.keys(TAB_META) as GoalTab[]).map((key) => {
              const active = tab === key
              const TabIcon = TAB_META[key].icon
              return (
                <Button
                  key={key}
                  size="sm"
                  flex={{ base: '1', sm: 'initial' }}
                  variant={active ? 'solid' : 'ghost'}
                  colorPalette={active ? 'teal' : 'gray'}
                  borderRadius="lg"
                  onClick={() => setTab(key)}
                  aria-current={active ? 'page' : undefined}
                  whiteSpace="nowrap"
                >
                  <TabIcon size={14} /> {TAB_META[key].label}
                  <Box
                    as="span"
                    ml="1"
                    fontSize="xs"
                    fontWeight="700"
                    px="1.5"
                    borderRadius="full"
                    bg={active ? 'whiteAlpha.250' : 'bg.muted'}
                    color={active ? 'white' : 'fg.subtle'}
                  >
                    {counts[key]}
                  </Box>
                </Button>
              )
            })}
          </Flex>

          {visible.length === 0 ? (
            <EmptyState
              icon={meta.icon}
              title={meta.emptyTitle}
              description={meta.emptyBody}
              action={
                tab === 'active' ? (
                  <Button colorPalette="teal" size="sm" onClick={() => openGoal(null)}>
                    <Plus size={15} /> New goal
                  </Button>
                ) : tab === 'completed' ? (
                  <Button variant="outline" size="sm" onClick={() => setTab('active')}>
                    View goals in progress
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <Text fontSize="sm" color="fg.subtle" mb="3">
                {visible.length} {visible.length === 1 ? 'goal' : 'goals'}
                {query.isFetching && !query.isPlaceholderData ? ' · refreshing…' : ''}
              </Text>
              <SimpleGrid columns={{ base: 1, md: 2 }} gap={{ base: '4', md: '5' }}>
                {visible.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} />
                ))}
              </SimpleGrid>
            </>
          )}
        </>
      )}
    </>
  )
}

function GoalGridSkeleton() {
  return (
    <SimpleGrid columns={{ base: 1, md: 2 }} gap="5" aria-label="Loading goals" role="status">
      {[0, 1, 2, 3].map((i) => (
        <Box key={i} h="208px" bg="bg.panel" borderWidth="1px" borderColor="border" borderRadius="2xl" className="ll-pulse" />
      ))}
    </SimpleGrid>
  )
}

function GoalCard({ goal }: { goal: Goal }) {
  const milestones = goal.milestones ?? []
  const done = milestones.filter((m) => m.isCompleted).length
  const due = goal.status === 'active' ? formatDueDate(goal.targetDate) : null
  const overdue = Boolean(due?.includes('overdue'))
  const accent = goal.category?.color ?? '#4F7F6E'

  return (
    <RouterBox to={`/goals/${goal.id}`} display="block" className="ll-lift" css={{ textDecoration: 'none' }} h="100%">
      <Surface p={{ base: '5', md: '6' }} h="100%" display="flex" flexDirection="column" position="relative" overflow="hidden">
        <Box position="absolute" left="0" top="0" bottom="0" w="3px" bg={accent} opacity={goal.status === 'archived' ? 0.35 : 0.85} aria-hidden="true" />
        <Flex justify="space-between" align="flex-start" gap="3" mb="3">
          <HStack gap="3" minW="0" align="flex-start">
            <Box flexShrink={0} mt="0.5">
              {goal.category ? (
                <EntityIcon icon={goal.category.icon} color={goal.category.color} />
              ) : (
                <EntityIcon icon="target" color="#A96A1F" />
              )}
            </Box>
            <Box minW="0">
              {goal.category ? (
                <Text fontSize="xs" fontWeight="600" letterSpacing="0.06em" textTransform="uppercase" color="fg.subtle" mb="0.5">
                  {goal.category.name}
                </Text>
              ) : null}
              <Text
                fontFamily="heading"
                fontSize={{ base: '1.35rem', md: '1.5rem' }}
                fontWeight="500"
                lineHeight="1.22"
                letterSpacing="-0.012em"
                color="fg"
                lineClamp={2}
              >
                {goal.title}
              </Text>
            </Box>
          </HStack>
          {goal.status === 'completed' ? (
            <Pill bg="teal.subtle" color="teal.fg">
              <CheckCircle2 size={12} /> Complete
            </Pill>
          ) : goal.status === 'archived' ? (
            <Pill bg="bg.muted" color="fg.subtle">
              <Archive size={12} /> Archived
            </Pill>
          ) : null}
        </Flex>

        {goal.description ? (
          <Text fontSize="sm" color="fg.muted" lineHeight="1.65" lineClamp={2} mb="4" flex="1">
            {goal.description}
          </Text>
        ) : (
          <Box flex="1" />
        )}

        <Box>
          <Flex justify="space-between" align="center" mb="1.5">
            <Text fontSize="xs" fontWeight="600" color="fg.muted">
              Progress
            </Text>
            <Text fontSize="sm" fontWeight="700" color="teal.700" _dark={{ color: 'teal.300' }} fontVariantNumeric="tabular-nums">
              {goal.progress}%
            </Text>
          </Flex>
          <Progress.Root value={goal.progress} size="sm" colorPalette="teal" shape="rounded">
            <Progress.Track bg="bg.muted">
              <Progress.Range />
            </Progress.Track>
          </Progress.Root>

          <HStack gap="2.5" mt="3" fontSize="xs" color="fg.subtle" wrap="wrap">
            {milestones.length > 0 ? (
              <Text as="span">
                {done} of {milestones.length} milestones
              </Text>
            ) : (
              <Text as="span">Progress tracked manually</Text>
            )}
            {goal.status === 'active' && due ? (
              <>
                <MutedDot />
                <Text as="span" color={overdue ? 'fg.error' : undefined} fontWeight={overdue ? '600' : undefined}>
                  {due}
                </Text>
              </>
            ) : null}
            {goal.status === 'completed' && goal.completedAt ? (
              <>
                <MutedDot />
                <Text as="span">Finished {formatDate(goal.completedAt, 'MMM d, yyyy')}</Text>
              </>
            ) : null}
            {goal.status === 'archived' && goal.targetDate ? (
              <>
                <MutedDot />
                <Text as="span">Target {formatDate(goal.targetDate, 'MMM d, yyyy')}</Text>
              </>
            ) : null}
          </HStack>

          {goal.convertedAchievementId ? (
            <HStack gap="1.5" mt="3" fontSize="xs" color="teal.700" _dark={{ color: 'teal.300' }} fontWeight="600">
              <Trophy size={13} aria-hidden="true" /> Turned into an achievement
            </HStack>
          ) : null}
        </Box>
      </Surface>
    </RouterBox>
  )
}
