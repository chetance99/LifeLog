import { useMemo, type ReactNode } from 'react'
import { Box, Button, Circle, Flex, Heading, HStack, Progress, SimpleGrid, Text, VStack } from '@chakra-ui/react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CalendarRange,
  Flame,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react'
import { Link as RouterLink } from 'react-router-dom'
import { StatCard } from '@/components/ui/StatCard'
import { EntityIcon } from '@/components/ui/EntityBits'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  Pill,
  Surface,
} from '@/components/ui/primitives'
import { useInsights } from '@/hooks/queries'
import { getErrorMessage } from '@/lib/supabase'
import type { InsightsData } from '@/services/insights'
import {
  buildCategoryBreakdown,
  buildEventSummary,
  buildMonthlySeries,
  buildYearlyAchievementSeries,
  computeJournalStats,
  summarizeBadges,
  summarizeGoals,
  type CategoryPoint,
} from './insights-utils'

const FALLBACK_COLORS = [
  '#3B6658',
  '#C6852F',
  '#7A5C8E',
  '#3F7F8C',
  '#B05E4E',
  '#6B7F6E',
  '#A57B3E',
  '#5B6C9E',
]

const CHART = {
  teal: 'var(--chakra-colors-teal-500)',
  tealLight: 'var(--chakra-colors-teal-300)',
  amber: 'var(--chakra-colors-orange-400)',
  amberLight: 'var(--chakra-colors-orange-300)',
  grid: 'var(--chakra-colors-border-muted)',
  tick: 'var(--chakra-colors-fg-subtle)',
  cursor: 'var(--chakra-colors-bg-muted)',
}

const tooltipContentStyle = {
  background: 'var(--chakra-colors-bg-panel)',
  border: '1px solid var(--chakra-colors-border)',
  borderRadius: 12,
  fontSize: 13,
  color: 'var(--chakra-colors-fg)',
  boxShadow: 'var(--chakra-shadows-card)',
}

const tooltipLabelStyle = { color: 'var(--chakra-colors-fg)', fontWeight: 600, marginBottom: 2 }
const tooltipItemStyle = { color: 'var(--chakra-colors-fg-muted)' }

const axisTick = { fill: CHART.tick, fontSize: 11.5 }

function categoryColor(point: CategoryPoint, index: number): string {
  return point.color ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length]
}

export function InsightsPage() {
  const query = useInsights()
  const data = query.data

  const derived = useMemo(() => {
    if (!data) return null
    return deriveInsights(data)
  }, [data])

  return (
    <>
      <PageHeader
        eyebrow="Insights"
        title="Your story in numbers"
        description="Patterns pulled quietly from your own entries — the seasons you tend to celebrate, the goals you finish, and the days you show up for yourself."
      />

      {query.isLoading ? (
        <PageSkeleton />
      ) : query.isError || !data || !derived ? (
        <ErrorState
          title="Your insights could not be loaded"
          description={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : derived.hasNothing ? (
        <EmptyState
          icon={BarChart3}
          title="Insights will appear as your story grows"
          description="Record an achievement, set a goal, write a journal entry or add a moment to your timeline. This page turns those entries into gentle patterns and milestones over time."
          action={
            <Button asChild colorPalette="teal">
              <RouterLink to="/achievements/new">
                <Sparkles size={16} /> Record your first achievement
              </RouterLink>
            </Button>
          }
        />
      ) : (
        <VStack align="stretch" gap={{ base: '6', md: '7' }}>
          <SimpleGrid columns={{ base: 2, lg: 4 }} gap={{ base: '3', md: '4' }}>
            <StatCard
              icon={Trophy}
              label="Achievements"
              value={data.achievements.length}
              hint={
                derived.topYear
                  ? `Busiest year: ${derived.topYear.year} (${derived.topYear.count})`
                  : 'Every win counts'
              }
              tone="teal"
              to="/achievements"
            />
            <StatCard
              icon={Target}
              label="Goals completed"
              value={derived.goals.completed}
              hint={
                derived.goals.active > 0
                  ? `${derived.goals.active} still in progress`
                  : derived.goals.total > 0
                    ? 'Nothing in progress right now'
                    : 'Set a goal to get moving'
              }
              tone="amber"
              to="/goals"
            />
            <StatCard
              icon={BookOpen}
              label="Journal entries"
              value={derived.journal.total}
              hint={
                derived.journal.thisMonth > 0
                  ? `${derived.journal.thisMonth} written this month`
                  : 'Write a line about today'
              }
              tone="blue"
              to="/journal"
            />
            <StatCard
              icon={Award}
              label="Badges earned"
              value={derived.badges.earned}
              hint={`of ${derived.badges.total} in your collection`}
              tone="rose"
              to="/badges"
            />
          </SimpleGrid>

          {/* Achievements over time */}
          <Box
            display="grid"
            gridTemplateColumns={{ base: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }}
            gap={{ base: '5', md: '5' }}
          >
            <Panel
              title="Achievements by year"
              subtitle="How your wins have gathered over time."
              icon={Trophy}
            >
              {data.achievements.length === 0 ? (
                <PanelEmpty>
                  Nothing to chart yet. Your achievements will gather here year by year.
                </PanelEmpty>
              ) : (
                <ChartBox label="Bar chart of achievements by year">
                  <BarChart data={derived.yearlyAchievements} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                    <XAxis
                      dataKey="year"
                      tick={axisTick}
                      tickLine={false}
                      axisLine={false}
                      interval={0}
                      tickMargin={8}
                    />
                    <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={tooltipContentStyle}
                      labelStyle={tooltipLabelStyle}
                      itemStyle={tooltipItemStyle}
                      cursor={{ fill: CHART.cursor, opacity: 0.55 }}
                    />
                    <Bar dataKey="count" name="Achievements" fill={CHART.teal} radius={[6, 6, 0, 0]} maxBarSize={46} />
                  </BarChart>
                </ChartBox>
              )}
            </Panel>

            <Panel
              title="The last twelve months"
              subtitle="A closer look at the year you’re living now."
              icon={Sparkles}
            >
              {data.achievements.length === 0 ? (
                <PanelEmpty>
                  Nothing to chart yet. Once you record an achievement, your recent rhythm will show up here.
                </PanelEmpty>
              ) : (
                <ChartBox label="Area chart of achievements over the last twelve months">
                  <AreaChart data={derived.monthlyAchievements} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="insights-achievement-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={CHART.teal} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={CHART.teal} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={axisTick}
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      minTickGap={16}
                    />
                    <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={tooltipContentStyle}
                      labelStyle={tooltipLabelStyle}
                      itemStyle={tooltipItemStyle}
                      cursor={{ stroke: CHART.grid, strokeWidth: 1 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="count"
                      name="Achievements"
                      stroke={CHART.teal}
                      strokeWidth={2.2}
                      fill="url(#insights-achievement-fill)"
                      dot={{ r: 2.5, fill: CHART.teal, strokeWidth: 0 }}
                      activeDot={{ r: 4.5, fill: CHART.teal, stroke: 'var(--chakra-colors-bg-panel)', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ChartBox>
              )}
            </Panel>
          </Box>

          {/* Categories + goals */}
          <Box
            display="grid"
            gridTemplateColumns={{ base: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }}
            gap={{ base: '5', md: '5' }}
          >
            <Panel
              title="Where your wins come from"
              subtitle="Achievements grouped by the parts of life they belong to."
              icon={BarChart3}
            >
              {derived.categories.length === 0 ? (
                <PanelEmpty>
                  Categories will be compared here once you record a few achievements.
                </PanelEmpty>
              ) : (
                <Flex direction={{ base: 'column', sm: 'row' }} align="center" gap={{ base: '4', sm: '6' }}>
                  <Box position="relative" w={{ base: '100%', sm: '210px' }} h="210px" flexShrink={0}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={derived.categories}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={58}
                          outerRadius={86}
                          paddingAngle={2.5}
                          stroke="none"
                        >
                          {derived.categories.map((entry, index) => (
                            <Cell key={entry.id} fill={categoryColor(entry, index)} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={tooltipContentStyle}
                          labelStyle={tooltipLabelStyle}
                          itemStyle={tooltipItemStyle}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <Box
                      position="absolute"
                      inset="0"
                      display="flex"
                      flexDirection="column"
                      alignItems="center"
                      justifyContent="center"
                      pointerEvents="none"
                    >
                      <Text fontFamily="heading" fontSize="2.1rem" fontWeight="500" lineHeight="1" color="fg">
                        {data.achievements.length}
                      </Text>
                      <Text fontSize="xs" color="fg.subtle" mt="1">
                        {data.achievements.length === 1 ? 'achievement' : 'achievements'}
                      </Text>
                    </Box>
                  </Box>
                  <VStack align="stretch" gap="2.5" flex="1" minW="0" w="100%">
                    {derived.categories.map((entry, index) => (
                      <Flex key={entry.id} align="center" gap="2.5" fontSize="sm">
                        <Box
                          w="10px"
                          h="10px"
                          borderRadius="full"
                          flexShrink={0}
                          style={{ backgroundColor: categoryColor(entry, index) }}
                          aria-hidden="true"
                        />
                        <Text color="fg" fontWeight="500" flex="1" minW="0" truncate>
                          {entry.name}
                        </Text>
                        <Text color="fg.muted" fontVariantNumeric="tabular-nums" flexShrink={0}>
                          {entry.value}
                        </Text>
                        <Text color="fg.subtle" fontSize="xs" w="36px" textAlign="right" flexShrink={0}>
                          {entry.percent}%
                        </Text>
                      </Flex>
                    ))}
                  </VStack>
                </Flex>
              )}
            </Panel>

            <Panel
              title="Goals in motion"
              subtitle="Completed goals versus the ones still asking for your attention."
              icon={Target}
            >
              {derived.goals.total === 0 ? (
                <PanelEmpty action={<RouterLink to="/goals">Set a goal <ArrowRight size={13} /></RouterLink>}>
                  No goals yet. When you set one, you’ll be able to see how many you bring home.
                </PanelEmpty>
              ) : (
                <Flex direction={{ base: 'column', sm: 'row' }} align="center" gap={{ base: '4', sm: '6' }}>
                  <Box position="relative" w={{ base: '100%', sm: '210px' }} h="210px" flexShrink={0}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={derived.goalSlices}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={58}
                          outerRadius={86}
                          paddingAngle={2.5}
                          stroke="none"
                        >
                          {derived.goalSlices.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={tooltipContentStyle}
                          labelStyle={tooltipLabelStyle}
                          itemStyle={tooltipItemStyle}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <Box
                      position="absolute"
                      inset="0"
                      display="flex"
                      flexDirection="column"
                      alignItems="center"
                      justifyContent="center"
                      pointerEvents="none"
                    >
                      <Text fontFamily="heading" fontSize="2.1rem" fontWeight="500" lineHeight="1" color="fg">
                        {derived.goals.completionRate}%
                      </Text>
                      <Text fontSize="xs" color="fg.subtle" mt="1">
                        completion rate
                      </Text>
                    </Box>
                  </Box>
                  <VStack align="stretch" gap="3" flex="1" minW="0" w="100%">
                    {derived.goalSlices.map((entry) => (
                      <Flex key={entry.name} align="center" gap="2.5" fontSize="sm">
                        <Box
                          w="10px"
                          h="10px"
                          borderRadius="full"
                          flexShrink={0}
                          bg={entry.color}
                          aria-hidden="true"
                        />
                        <Text color="fg" fontWeight="500" flex="1">
                          {entry.name}
                        </Text>
                        <Text color="fg.muted" fontVariantNumeric="tabular-nums" fontWeight="600">
                          {entry.value}
                        </Text>
                      </Flex>
                    ))}
                    <Box borderTopWidth="1px" borderColor="border.muted" pt="3" mt="0.5">
                      <Text fontSize="xs" color="fg.subtle" lineHeight="1.55">
                        {derived.goals.archived > 0
                          ? 'Archived goals are left out of your completion rate.'
                          : 'Completion rate is completed goals divided by all goals you’ve kept active.'}
                      </Text>
                    </Box>
                  </VStack>
                </Flex>
              )}
            </Panel>
          </Box>

          {/* Journal rhythm */}
          <Box
            display="grid"
            gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1.6fr) minmax(0, 1fr)' }}
            gap={{ base: '5', md: '5' }}
          >
            <Panel
              title="Your writing rhythm"
              subtitle="Journal entries across the last twelve months."
              icon={BookOpen}
            >
              {data.journals.length === 0 ? (
                <PanelEmpty>
                  Nothing written yet. A single sentence counts — your entries will paint a rhythm here over time.
                </PanelEmpty>
              ) : (
                <ChartBox label="Area chart of journal entries over the last twelve months">
                  <AreaChart data={derived.monthlyJournals} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="insights-journal-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={CHART.amber} stopOpacity={0.32} />
                        <stop offset="100%" stopColor={CHART.amber} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={axisTick}
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      minTickGap={16}
                    />
                    <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={tooltipContentStyle}
                      labelStyle={tooltipLabelStyle}
                      itemStyle={tooltipItemStyle}
                      cursor={{ stroke: CHART.grid, strokeWidth: 1 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="count"
                      name="Journal entries"
                      stroke={CHART.amber}
                      strokeWidth={2.2}
                      fill="url(#insights-journal-fill)"
                      dot={{ r: 2.5, fill: CHART.amber, strokeWidth: 0 }}
                      activeDot={{ r: 4.5, fill: CHART.amber, stroke: 'var(--chakra-colors-bg-panel)', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ChartBox>
              )}
            </Panel>

            <Surface p={{ base: '5', md: '6' }}>
              <HStack gap="2" mb="1">
                <Box color="orange.500" _dark={{ color: 'orange.300' }} display="inline-flex">
                  <Flame size={18} aria-hidden="true" />
                </Box>
                <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.4rem">
                  Showing up
                </Heading>
              </HStack>
              <Text fontSize="sm" color="fg.muted" lineHeight="1.6" mb="5">
                Streaks count days with at least one journal entry.
              </Text>
              <VStack align="stretch" gap="0">
                <HabitRow
                  label="Current streak"
                  value={derived.journal.currentStreak}
                  unit={derived.journal.currentStreak === 1 ? 'day' : 'days'}
                  highlight
                />
                <HabitRow
                  label="Longest streak"
                  value={derived.journal.longestStreak}
                  unit={derived.journal.longestStreak === 1 ? 'day' : 'days'}
                />
                <HabitRow
                  label="Days written"
                  value={derived.journal.activeDays}
                  unit={derived.journal.activeDays === 1 ? 'day' : 'days'}
                />
                <HabitRow
                  label="Entries in last 30 days"
                  value={derived.journal.last30Days}
                  unit={derived.journal.last30Days === 1 ? 'entry' : 'entries'}
                  last
                />
              </VStack>
              {derived.journal.currentStreak >= 3 ? (
                <Box mt="5" bg="orange.subtle" borderRadius="xl" px="3.5" py="3">
                  <Text fontSize="sm" color="fg" fontWeight="500" lineHeight="1.55">
                    {derived.journal.currentStreak} days in a row — a quiet ritual is taking shape.
                  </Text>
                </Box>
              ) : null}
            </Surface>
          </Box>

          {/* Moments + badges */}
          <Box
            display="grid"
            gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1.15fr) minmax(0, 0.85fr)' }}
            gap={{ base: '5', md: '5' }}
          >
            <Panel
              title="Moments & milestones"
              subtitle="Life events and milestones added to your timeline."
              icon={CalendarRange}
              action={
                <Pill bg="bg.muted" color="fg.muted">
                  {derived.events.total} {derived.events.total === 1 ? 'moment' : 'moments'}
                </Pill>
              }
            >
              {data.events.length === 0 ? (
                <PanelEmpty action={<RouterLink to="/timeline">Add a moment <ArrowRight size={13} /></RouterLink>}>
                  No timeline moments yet. Turning points, trips and quiet milestones will be counted here.
                </PanelEmpty>
              ) : (
                <>
                  <HStack gap="2" wrap="wrap" mb="3">
                    <Pill bg="orange.subtle" color="orange.fg">
                      <Box w="7px" h="7px" borderRadius="full" bg="orange.400" aria-hidden="true" />
                      {derived.events.milestones} {derived.events.milestones === 1 ? 'milestone' : 'milestones'}
                    </Pill>
                    <Pill bg="teal.subtle" color="teal.fg">
                      <Box w="7px" h="7px" borderRadius="full" bg="teal.500" aria-hidden="true" />
                      {derived.events.lifeEvents} {derived.events.lifeEvents === 1 ? 'life event' : 'life events'}
                    </Pill>
                  </HStack>
                  <ChartBox label="Stacked bar chart of milestones and life events by year" height="220px">
                    <BarChart data={derived.events.yearly} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                      <XAxis
                        dataKey="year"
                        tick={axisTick}
                        tickLine={false}
                        axisLine={false}
                        interval={0}
                        tickMargin={8}
                      />
                      <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={tooltipContentStyle}
                        labelStyle={tooltipLabelStyle}
                        itemStyle={tooltipItemStyle}
                        cursor={{ fill: CHART.cursor, opacity: 0.55 }}
                      />
                      <Bar
                        dataKey="lifeEvents"
                        name="Life events"
                        stackId="moments"
                        fill={CHART.teal}
                        maxBarSize={40}
                      />
                      <Bar
                        dataKey="milestones"
                        name="Milestones"
                        stackId="moments"
                        fill={CHART.amber}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={40}
                      />
                    </BarChart>
                  </ChartBox>
                </>
              )}
            </Panel>

            <Surface p={{ base: '5', md: '6' }} display="flex" flexDirection="column">
              <Flex justify="space-between" align="flex-start" gap="3" mb="1">
                <HStack gap="2">
                  <Box color="orange.500" _dark={{ color: 'orange.300' }} display="inline-flex">
                    <Award size={18} aria-hidden="true" />
                  </Box>
                  <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.4rem">
                    Badge progress
                  </Heading>
                </HStack>
                <Button asChild size="xs" variant="ghost" color="fg.muted" flexShrink={0}>
                  <RouterLink to="/badges">
                    All badges <ArrowRight size={13} />
                  </RouterLink>
                </Button>
              </Flex>
              <Text fontSize="sm" color="fg.muted" lineHeight="1.6" mb="4">
                {derived.badges.earned} of {derived.badges.total} earned. Here’s what’s closest to unlocking.
              </Text>

              {derived.badges.inProgress.length === 0 ? (
                <Box flex="1" display="flex" alignItems="center">
                  <Text fontSize="sm" color="fg.subtle" fontStyle="italic" lineHeight="1.65">
                    {derived.badges.earned === derived.badges.total && derived.badges.total > 0
                      ? 'Every badge in your collection has been earned. Extraordinary.'
                      : 'No badge progress yet. Add an achievement, finish a goal or write a journal entry to start moving the needle.'}
                  </Text>
                </Box>
              ) : (
                <VStack align="stretch" gap="4" flex="1">
                  {derived.badges.inProgress.slice(0, 5).map((badge) => (
                    <Box key={badge.id}>
                      <Flex align="center" gap="3" mb="1.5">
                        <EntityIcon icon={badge.icon} color={badge.color} size="sm" />
                        <Box flex="1" minW="0">
                          <Flex justify="space-between" align="baseline" gap="2">
                            <Text fontSize="sm" fontWeight="600" color="fg" truncate>
                              {badge.name}
                            </Text>
                            <Text fontSize="xs" color="fg.subtle" fontVariantNumeric="tabular-nums" flexShrink={0}>
                              {badge.current} / {badge.threshold}
                            </Text>
                          </Flex>
                        </Box>
                      </Flex>
                      <Progress.Root value={badge.percent} size="sm" colorPalette="teal" shape="rounded">
                        <Progress.Track bg="bg.muted">
                          <Progress.Range />
                        </Progress.Track>
                      </Progress.Root>
                    </Box>
                  ))}
                  {derived.badges.earned > 0 ? (
                    <HStack gap="2" mt="auto" pt="2" color="teal.700" _dark={{ color: 'teal.300' }}>
                      <Circle size="6" bg="teal.subtle">
                        <Trophy size={13} aria-hidden="true" />
                      </Circle>
                      <Text fontSize="xs" fontWeight="600">
                        {derived.badges.earned} {derived.badges.earned === 1 ? 'badge' : 'badges'} already on your shelf
                      </Text>
                    </HStack>
                  ) : null}
                </VStack>
              )}
            </Surface>
          </Box>
        </VStack>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Derivations
// ---------------------------------------------------------------------------

function deriveInsights(data: InsightsData) {
  const yearlyAchievements = buildYearlyAchievementSeries(data.achievements)
  const monthlyAchievements = buildMonthlySeries(data.achievements.map((item) => item.achievedOn))
  const monthlyJournals = buildMonthlySeries(data.journals.map((item) => item.entryDate))
  const categories = buildCategoryBreakdown(data.achievements)
  const goals = summarizeGoals(data.goals)
  const journal = computeJournalStats(data.journals)
  const events = buildEventSummary(data.events)
  const badges = summarizeBadges(data.badges)

  const topYear = [...yearlyAchievements].sort((a, b) => b.count - a.count || b.year.localeCompare(a.year))[0]

  const goalSlices = [
    { name: 'Completed', value: goals.completed, color: CHART.teal },
    { name: 'In progress', value: goals.active, color: CHART.amber },
    { name: 'Archived', value: goals.archived, color: 'var(--chakra-colors-border-emphasized)' },
  ].filter((slice) => slice.value > 0)

  const hasNothing =
    data.achievements.length === 0 &&
    data.goals.length === 0 &&
    data.journals.length === 0 &&
    data.events.length === 0

  return {
    yearlyAchievements,
    monthlyAchievements,
    monthlyJournals,
    categories,
    goals,
    goalSlices,
    journal,
    events,
    badges,
    topYear: topYear && topYear.count > 0 ? topYear : null,
    hasNothing,
  }
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

function Panel({
  title,
  subtitle,
  icon: Icon,
  action,
  children,
}: {
  title: string
  subtitle: string
  icon: typeof Trophy
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <Surface p={{ base: '5', md: '6' }} display="flex" flexDirection="column" minW="0">
      <Flex justify="space-between" align="flex-start" gap="3" mb="1">
        <HStack gap="2">
          <Box color="teal.600" _dark={{ color: 'teal.300' }} display="inline-flex">
            <Icon size={18} aria-hidden="true" />
          </Box>
          <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.4rem" letterSpacing="-0.01em">
            {title}
          </Heading>
        </HStack>
        {action}
      </Flex>
      <Text fontSize="sm" color="fg.muted" lineHeight="1.6" mb="4">
        {subtitle}
      </Text>
      <Box flex="1" minW="0">
        {children}
      </Box>
    </Surface>
  )
}

function ChartBox({
  children,
  label,
  height = '250px',
}: {
  children: ReactNode
  label: string
  height?: string
}) {
  return (
    <Box w="100%" h={height} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        {children as React.ReactElement}
      </ResponsiveContainer>
    </Box>
  )
}

function PanelEmpty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <VStack align="flex-start" gap="3" py={{ base: '6', md: '8' }} px="1">
      <Text fontSize="sm" color="fg.subtle" lineHeight="1.65">
        {children}
      </Text>
      {action ? (
        <Button asChild size="sm" variant="outline" colorPalette="teal">
          {action}
        </Button>
      ) : null}
    </VStack>
  )
}

function HabitRow({
  label,
  value,
  unit,
  highlight = false,
  last = false,
}: {
  label: string
  value: number
  unit: string
  highlight?: boolean
  last?: boolean
}) {
  return (
    <Flex
      align="baseline"
      justify="space-between"
      gap="3"
      py="3.5"
      borderBottomWidth={last ? '0' : '1px'}
      borderColor="border.muted"
    >
      <Text fontSize="sm" color="fg.muted">
        {label}
      </Text>
      <Text
        fontFamily="heading"
        fontSize={highlight ? '1.6rem' : '1.3rem'}
        fontWeight="500"
        color={highlight ? 'orange.600' : 'fg'}
        _dark={{ color: highlight ? 'orange.300' : 'fg' }}
        lineHeight="1"
        fontVariantNumeric="tabular-nums"
        flexShrink={0}
      >
        {value}{' '}
        <Text as="span" fontFamily="body" fontSize="xs" fontWeight="500" color="fg.subtle">
          {unit}
        </Text>
      </Text>
    </Flex>
  )
}
