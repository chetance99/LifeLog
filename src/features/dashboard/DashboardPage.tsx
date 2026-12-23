import {
  Box,
  Button,
  Circle,
  Flex,
  Heading,
  HStack,
  Progress,
  SimpleGrid,
  Text,
  VStack,
} from '@chakra-ui/react'
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarPlus,
  Clock,
  Feather,
  Flag,
  Plus,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react'
import { Link as RouterLink } from 'react-router-dom'
import { format } from 'date-fns'
import { useAuth } from '@/features/auth/AuthProvider'
import { useDashboard, useProfile } from '@/hooks/queries'
import { useQuickAdd } from '@/features/quick-add/QuickAdd'
import {
  EmptyState,
  ErrorState,
  MutedDot,
  PageHeader,
  PageSkeleton,
  Pill,
  RouterFlex,
  RouterSurface,
  SectionHeading,
  Surface,
} from '@/components/ui/primitives'
import { StatCard } from '@/components/ui/StatCard'
import { CategoryChip, EntityIcon, hexAlpha } from '@/components/ui/EntityBits'
import { SignedImage } from '@/components/media/SignedImage'
import { getErrorMessage } from '@/lib/supabase'
import { excerpt, formatDate, formatDueDate } from '@/lib/utils'
import type { Achievement, Goal, JournalEntry, TimelineEvent } from '@/types/domain'

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 5) return 'Still up'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function weekHint(count: number, singular: string): string {
  if (count === 0) return `No new ${singular} in the last 7 days`
  return `+${count} in the last 7 days`
}

export function DashboardPage() {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const { data, isLoading, isError, error, refetch } = useDashboard()
  const { openGoal, openEvent } = useQuickAdd()
  const firstName = profile?.displayName?.trim().split(/\s+/)[0] || user?.email?.split('@')[0] || 'Friend'

  if (isLoading) return <PageSkeleton />
  if (isError || !data) {
    return (
      <>
        <PageHeader eyebrow="Home" title={`Welcome back, ${firstName}`} />
        <ErrorState
          title="Your dashboard could not be loaded"
          description={getErrorMessage(error)}
          onRetry={() => void refetch()}
        />
      </>
    )
  }

  const isBrandNew =
    data.achievementsCount === 0 &&
    data.journalCount === 0 &&
    data.activeGoalsCount === 0 &&
    data.completedGoalsCount === 0

  const today = format(new Date(), 'EEEE, MMMM d')

  return (
    <>
      <PageHeader
        eyebrow={today}
        title={`${greeting()}, ${firstName}.`}
        description={
          isBrandNew
            ? 'This is your private record of a life well lived. Start with one small win from lately — it counts.'
            : 'Here’s the story you’ve been writing lately, and what’s waiting just ahead.'
        }
      />

      {isBrandNew ? (
        <Surface
          p={{ base: '5', md: '7' }}
          mb="7"
          overflow="hidden"
          position="relative"
          bg="linear-gradient(135deg, var(--chakra-colors-teal-900), var(--chakra-colors-teal-950))"
          color="white"
          borderColor="transparent"
          _dark={{ bg: 'linear-gradient(135deg, #16241f, #0c1411)' }}
        >
          <Box maxW="640px">
            <Pill bg="whiteAlpha.200" color="orange.200">
              <Sparkles size={12} /> Your first page
            </Pill>
            <Heading
              as="h2"
              fontFamily="heading"
              fontWeight="400"
              fontSize={{ base: '1.8rem', md: '2.3rem' }}
              lineHeight="1.15"
              letterSpacing="-0.02em"
              mt="4"
              mb="2"
              color="white"
            >
              A blank page is really an invitation.
            </Heading>
            <Text color="teal.100" fontSize="md" lineHeight="1.65" mb="5" opacity="0.9">
              Pick whichever feels easiest. You can add photos, write as much or as little as you like, and nothing here
              is ever shared or made public.
            </Text>
            <HStack gap="3" wrap="wrap">
              <Button asChild size="md" bg="orange.300" color="teal.950" _hover={{ bg: 'orange.200' }}>
                <RouterLink to="/achievements/new">
                  <Trophy size={16} /> Record an achievement
                </RouterLink>
              </Button>
              <Button asChild size="md" variant="outline" color="white" borderColor="whiteAlpha.400" _hover={{ bg: 'whiteAlpha.100' }}>
                <RouterLink to="/journal/new">
                  <Feather size={16} /> Write a journal entry
                </RouterLink>
              </Button>
            </HStack>
          </Box>
          <Box
            aria-hidden="true"
            position="absolute"
            right="-60px"
            bottom="-80px"
            w="300px"
            h="300px"
            borderRadius="full"
            bg="orange.300"
            opacity="0.16"
            filter="blur(10px)"
            display={{ base: 'none', lg: 'block' }}
          />
        </Surface>
      ) : null}

      <SimpleGrid columns={{ base: 2, lg: 4 }} gap={{ base: '3', md: '4' }} mb="8">
        <StatCard
          icon={Trophy}
          label="Achievements"
          value={data.achievementsCount}
          hint={weekHint(data.weeklyAchievementsCount, 'achievements')}
          to="/achievements"
        />
        <StatCard
          icon={Target}
          label="Active goals"
          value={data.activeGoalsCount}
          hint={
            data.completedGoalsCount > 0
              ? `${data.completedGoalsCount} completed so far`
              : data.activeGoalsCount > 0
                ? 'Keep moving, one step at a time'
                : 'Set a goal when you’re ready'
          }
          tone="amber"
          to="/goals"
        />
        <StatCard
          icon={BookOpen}
          label="Journal entries"
          value={data.journalCount}
          hint={weekHint(data.weeklyJournalCount, 'entries')}
          tone="blue"
          to="/journal"
        />
        <StatCard
          icon={Award}
          label="Badges earned"
          value={data.badgesCount}
          hint={data.badgesCount > 0 ? 'Milestones worth smiling about' : 'Earned automatically as you grow'}
          tone="rose"
          to="/badges"
        />
      </SimpleGrid>

      {data.dueGoals.length > 0 ? (
        <Surface
          mb="8"
          p={{ base: '4', md: '5' }}
          borderColor="orange.200"
          bg="bg.warning"
          _dark={{ borderColor: 'orange.800' }}
        >
          <HStack align="flex-start" gap="3.5">
            <Circle size="9" bg="orange.200" color="orange.900" flexShrink={0}>
              <Clock size={17} aria-hidden="true" />
            </Circle>
            <Box flex="1" minW="0">
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.25rem" mb="1">
                {data.dueGoals.some((goal) => (formatDueDate(goal.targetDate) ?? '').includes('overdue'))
                  ? 'A few goals need a little attention'
                  : 'Goals coming up soon'}
              </Heading>
              <VStack align="stretch" gap="2" mt="2">
                {data.dueGoals.map((goal) => {
                  const due = formatDueDate(goal.targetDate) ?? ''
                  const overdue = due.includes('overdue')
                  return (
                    <RouterFlex
                      key={goal.id}
                      to={`/goals/${goal.id}`}
                      align="center"
                      justify="space-between"
                      gap="3"
                      px="3"
                      py="2"
                      borderRadius="lg"
                      bg="bg.panel"
                      borderWidth="1px"
                      borderColor="border.muted"
                      _hover={{ borderColor: 'orange.300' }}
                      css={{ textDecoration: 'none' }}
                    >
                      <Text fontSize="sm" fontWeight="500" color="fg" truncate>
                        {goal.title}
                      </Text>
                      <Pill bg={overdue ? 'bg.error' : 'bg.subtle'} color={overdue ? 'fg.error' : 'fg.muted'}>
                        {due}
                      </Pill>
                    </RouterFlex>
                  )
                })}
              </VStack>
            </Box>
          </HStack>
        </Surface>
      ) : null}

      <Box display="grid" gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1.55fr) minmax(0, 1fr)' }} gap={{ base: '8', lg: '7' }} alignItems="start">
        <VStack align="stretch" gap={{ base: '8', lg: '9' }} minW="0">
          <Box as="section" aria-labelledby="recent-achievements-heading">
            <SectionHeading
              title="Recent achievements"
              subtitle="The wins you’ve captured most recently."
              action={
                <Button asChild variant="ghost" size="sm" color="teal.600" _dark={{ color: 'teal.300' }}>
                  <RouterLink to="/achievements">
                    View all <ArrowRight size={14} />
                  </RouterLink>
                </Button>
              }
            />
            <Box id="recent-achievements-heading" srOnly>
              Recent achievements
            </Box>
            {data.recentAchievements.length === 0 ? (
              <EmptyState
                icon={Trophy}
                title="No achievements yet"
                description="Whether it’s finishing a course, a personal best or a quiet act of courage — write down your first win."
                action={
                  <Button asChild colorPalette="teal" size="sm">
                    <RouterLink to="/achievements/new">
                      <Plus size={15} /> Record an achievement
                    </RouterLink>
                  </Button>
                }
                compact
              />
            ) : (
              <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                {data.recentAchievements.map((achievement) => (
                  <AchievementCard key={achievement.id} achievement={achievement} />
                ))}
              </SimpleGrid>
            )}
          </Box>

          <Box as="section">
            <SectionHeading
              title="From your journal"
              subtitle="Recent reflections and everyday moments."
              action={
                <Button asChild variant="ghost" size="sm" color="teal.600" _dark={{ color: 'teal.300' }}>
                  <RouterLink to="/journal">
                    View all <ArrowRight size={14} />
                  </RouterLink>
                </Button>
              }
            />
            {data.recentJournal.length === 0 ? (
              <EmptyState
                icon={Feather}
                title="Your journal is waiting"
                description="A few honest lines about today are enough. Photos and tags are welcome but never required."
                action={
                  <Button asChild colorPalette="teal" size="sm">
                    <RouterLink to="/journal/new">
                      <Plus size={15} /> Write an entry
                    </RouterLink>
                  </Button>
                }
                compact
              />
            ) : (
              <VStack align="stretch" gap="3">
                {data.recentJournal.map((entry) => (
                  <JournalPreview key={entry.id} entry={entry} />
                ))}
              </VStack>
            )}
          </Box>
        </VStack>

        <VStack align="stretch" gap={{ base: '8', lg: '9' }} minW="0">
          <Box as="section">
            <SectionHeading
              title="Goals in motion"
              subtitle="What you’re working toward right now."
              action={
                <Button asChild variant="ghost" size="sm" color="teal.600" _dark={{ color: 'teal.300' }}>
                  <RouterLink to="/goals">
                    All goals <ArrowRight size={14} />
                  </RouterLink>
                </Button>
              }
            />
            {data.activeGoals.length === 0 ? (
              <EmptyState
                icon={Target}
                title="No active goals"
                description="Give tomorrow a direction. Add a goal and break it into a few milestones."
                action={
                  <Button size="sm" colorPalette="teal" onClick={() => openGoal(null)}>
                    <Plus size={15} /> Create a goal
                  </Button>
                }
                compact
              />
            ) : (
              <VStack align="stretch" gap="3">
                {data.activeGoals.map((goal) => (
                  <GoalPreview key={goal.id} goal={goal} />
                ))}
              </VStack>
            )}
          </Box>

          <Box as="section">
            <SectionHeading
              title="Milestones"
              subtitle="Turning points you’ve marked along the way."
              action={
                <Button size="sm" variant="outline" onClick={() => openEvent(null)}>
                  <CalendarPlus size={14} /> Add
                </Button>
              }
            />
            {data.recentMilestones.length === 0 ? (
              <Surface p="5" textAlign="center">
                <Box color="fg.subtle" display="inline-flex" mb="2">
                  <Flag size={20} aria-hidden="true" />
                </Box>
                <Text fontSize="sm" color="fg.muted" lineHeight="1.6" mb="3">
                  Mark big turning points — a move, a graduation, a fresh start — as milestones so they stand out here.
                </Text>
                <Button size="sm" variant="outline" onClick={() => openEvent(null)}>
                  <CalendarPlus size={14} /> Add a milestone
                </Button>
              </Surface>
            ) : (
              <VStack align="stretch" gap="2.5">
                {data.recentMilestones.map((event) => (
                  <MilestoneRow key={event.id} event={event} />
                ))}
              </VStack>
            )}
          </Box>
        </VStack>
      </Box>
    </>
  )
}

function AchievementCard({ achievement }: { achievement: Achievement }) {
  const category = achievement.category
  return (
    <RouterSurface
      to={`/achievements/${achievement.id}`}
      display="block"
      overflow="hidden"
      className="ll-lift"
      css={{ textDecoration: 'none' }}
    >
      <Box aspectRatio="16 / 9" bg="bg.muted" overflow="hidden" position="relative">
        {achievement.coverMediaId ? (
          <SignedImage path={achievement.media?.find((m) => m.id === achievement.coverMediaId)?.storagePath} alt={achievement.title} />
        ) : (
          <Box
            w="100%"
            h="100%"
            display="flex"
            alignItems="center"
            justifyContent="center"
            css={{
              background: category
                ? `linear-gradient(135deg, ${hexAlpha(category.color, 0.22)}, ${hexAlpha(category.color, 0.06)})`
                : 'linear-gradient(135deg, var(--chakra-colors-teal-100), var(--chakra-colors-orange-100))',
            }}
          >
            <EntityIcon icon={category?.icon ?? 'trophy'} color={category?.color ?? '#2F5247'} size="lg" />
          </Box>
        )}
        {achievement.isPinned ? (
          <Box position="absolute" top="2.5" right="2.5">
            <Pill bg="bg.panel" color="fg.muted" borderColor="border">
              Pinned
            </Pill>
          </Box>
        ) : null}
      </Box>
      <Box p="4">
        {category ? (
          <Box mb="2">
            <CategoryChip category={category} />
          </Box>
        ) : null}
        <Text fontFamily="heading" fontSize="1.22rem" fontWeight="500" lineHeight="1.25" letterSpacing="-0.01em" color="fg" lineClamp={2}>
          {achievement.title}
        </Text>
        <Text fontSize="sm" color="fg.muted" mt="1.5" lineClamp={2} lineHeight="1.55">
          {achievement.description || 'A moment worth remembering.'}
        </Text>
        <HStack gap="2" mt="3" fontSize="xs" color="fg.subtle">
          <Text as="span">{formatDate(achievement.achievedOn)}</Text>
        </HStack>
      </Box>
    </RouterSurface>
  )
}

function JournalPreview({ entry }: { entry: JournalEntry }) {
  const cover = entry.coverMediaId
    ? entry.media?.find((m) => m.id === entry.coverMediaId) ?? entry.media?.find((m) => m.kind === 'image')
    : entry.media?.find((m) => m.kind === 'image')
  return (
    <RouterSurface
      to={`/journal/${entry.id}`}
      display="block"
      p="4"
      className="ll-lift"
      css={{ textDecoration: 'none' }}
    >
      <Flex gap="4" align="center">
        <Box flex="1" minW="0">
          <HStack gap="2" fontSize="xs" color="fg.subtle" mb="1">
            <Text as="span">{formatDate(entry.entryDate)}</Text>
            {entry.tags && entry.tags.length > 0 ? (
              <>
                <MutedDot />
                <Text as="span" truncate>
                  {entry.tags.slice(0, 3).map((tag) => `#${tag}`).join(' ')}
                </Text>
              </>
            ) : null}
          </HStack>
          <Text fontWeight="600" fontSize="md" color="fg" lineClamp={1}>
            {entry.title || 'Untitled entry'}
          </Text>
          <Text fontSize="sm" color="fg.muted" mt="1" lineClamp={2} lineHeight="1.55">
            {excerpt(entry.contentText || 'No text in this entry.', 140)}
          </Text>
        </Box>
        {cover ? (
          <Box w={{ base: '68px', sm: '88px' }} h={{ base: '68px', sm: '88px' }} borderRadius="xl" overflow="hidden" flexShrink={0} bg="bg.muted">
            <SignedImage path={cover.storagePath} alt="" />
          </Box>
        ) : null}
      </Flex>
    </RouterSurface>
  )
}

function GoalPreview({ goal }: { goal: Goal }) {
  const milestones = goal.milestones ?? []
  const done = milestones.filter((m) => m.isCompleted).length
  const due = formatDueDate(goal.targetDate)
  return (
    <RouterSurface
      to={`/goals/${goal.id}`}
      display="block"
      p="4"
      className="ll-lift"
      css={{ textDecoration: 'none' }}
    >
      <Flex align="flex-start" justify="space-between" gap="3" mb="2.5">
        <HStack gap="2.5" minW="0">
          {goal.category ? (
            <EntityIcon icon={goal.category.icon} color={goal.category.color} size="sm" />
          ) : (
            <EntityIcon icon="target" color="#A96A1F" size="sm" />
          )}
          <Text fontWeight="600" color="fg" truncate>
            {goal.title}
          </Text>
        </HStack>
        <Text fontSize="sm" fontWeight="600" color="teal.700" _dark={{ color: 'teal.300' }} flexShrink={0} fontVariantNumeric="tabular-nums">
          {goal.progress}%
        </Text>
      </Flex>
      <Progress.Root value={goal.progress} size="sm" colorPalette="teal" shape="rounded">
        <Progress.Track bg="bg.muted">
          <Progress.Range />
        </Progress.Track>
      </Progress.Root>
      <HStack gap="2.5" mt="2.5" fontSize="xs" color="fg.subtle" wrap="wrap">
        {milestones.length > 0 ? (
          <Text as="span">
            {done} of {milestones.length} milestones
          </Text>
        ) : (
          <Text as="span">Progress tracked manually</Text>
        )}
        {due ? (
          <>
            <MutedDot />
            <Text as="span" color={due.includes('overdue') ? 'fg.error' : undefined}>
              {due}
            </Text>
          </>
        ) : null}
      </HStack>
    </RouterSurface>
  )
}

function MilestoneRow({ event }: { event: TimelineEvent }) {
  const cover = event.coverMediaId ? event.media?.find((m) => m.id === event.coverMediaId) : undefined
  return (
    <RouterSurface to={`/timeline?event=${event.id}`} display="block" p="3.5" className="ll-lift" css={{ textDecoration: 'none' }}>
      <HStack gap="3.5" align="center">
        {cover ? (
          <Box w="52px" h="52px" borderRadius="lg" overflow="hidden" flexShrink={0} bg="bg.muted">
            <SignedImage path={cover.storagePath} alt="" />
          </Box>
        ) : (
          <Circle size="11" bg="orange.subtle" color="orange.fg" flexShrink={0}>
            <Flag size={17} aria-hidden="true" />
          </Circle>
        )}
        <Box minW="0" flex="1">
          <Text fontWeight="600" fontSize="sm" color="fg" truncate>
            {event.title}
          </Text>
          <Text fontSize="xs" color="fg.subtle" mt="0.5">
            {formatDate(event.eventDate, 'MMMM d, yyyy')}
          </Text>
        </Box>
        <ArrowRight size={15} color="var(--chakra-colors-fg-subtle)" aria-hidden="true" />
      </HStack>
    </RouterSurface>
  )
}
