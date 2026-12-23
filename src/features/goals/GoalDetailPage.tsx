import { useEffect, useMemo, useState } from 'react'
import {
  Box,
  Button,
  Circle,
  Field,
  Flex,
  Heading,
  HStack,
  IconButton,
  Input,
  NativeSelect,
  Progress,
  Spinner,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  CircleDot,
  Flag,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
} from 'lucide-react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import {
  AppDialog,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  InlineError,
  LoadingState,
  PageHeader,
  Pill,
  Surface,
} from '@/components/ui/primitives'
import { CategoryChip, EntityIcon } from '@/components/ui/EntityBits'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/features/auth/AuthProvider'
import { useQuickAdd } from '@/features/quick-add/QuickAdd'
import { useCategories, useGoal } from '@/hooks/queries'
import { useOnlineStatus } from '@/hooks/useUtility'
import { invalidateContent, qk } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import {
  addMilestone,
  convertGoalToAchievement,
  completeGoal,
  deleteGoal,
  deleteMilestone,
  reopenGoal,
  setGoalArchived,
  setGoalProgress,
  setMilestoneCompleted,
  updateMilestone,
} from '@/services/goals'
import { formatDate, formatDateLong, formatDueDate, formatTimestamp, todayIso } from '@/lib/utils'
import type { GoalMilestone } from '@/types/domain'

export function GoalDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const online = useOnlineStatus()
  const { openGoal } = useQuickAdd()
  const query = useGoal(id)

  const [confirmDelete, setConfirmDelete] = useState(false)
  const [convertOpen, setConvertOpen] = useState(false)
  const [editingMilestone, setEditingMilestone] = useState<GoalMilestone | null>(null)
  const [deletingMilestone, setDeletingMilestone] = useState<GoalMilestone | null>(null)

  const goal = query.data?.goal
  const history = query.data?.history ?? []
  const milestones = goal?.milestones ?? []
  const doneCount = milestones.filter((m) => m.isCompleted).length

  function refresh() {
    if (!id) return Promise.resolve()
    return Promise.all([
      invalidateContent(queryClient),
      queryClient.invalidateQueries({ queryKey: qk.goal(id) }),
      queryClient.invalidateQueries({ queryKey: qk.goals }),
    ]).then(() => undefined)
  }

  const completeMutation = useMutation({
    mutationFn: () => completeGoal(id!),
    onSuccess: async () => {
      await refresh()
      toast.success('Goal completed', 'A proud moment — it’s now marked complete.')
    },
    onError: (error) => toast.error('Could not complete the goal', getErrorMessage(error)),
  })

  const reopenMutation = useMutation({
    mutationFn: () => reopenGoal(id!),
    onSuccess: async () => {
      await refresh()
      toast.success('Goal reopened', 'It’s active again — pick up where you left off.')
    },
    onError: (error) => toast.error('Could not reopen the goal', getErrorMessage(error)),
  })

  const archiveMutation = useMutation({
    mutationFn: (archived: boolean) => setGoalArchived(id!, archived),
    onSuccess: async (_data, archived) => {
      await refresh()
      toast.success(archived ? 'Goal archived' : 'Goal restored', archived ? 'You can restore it any time from the Archived tab.' : undefined)
    },
    onError: (error) => toast.error('Could not update the goal', getErrorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteGoal(id!),
    onSuccess: async () => {
      await refresh()
      toast.success('Goal deleted')
      navigate('/goals', { replace: true })
    },
    onError: (error) => {
      setConfirmDelete(false)
      toast.error('Could not delete the goal', getErrorMessage(error))
    },
  })

  const toggleMilestoneMutation = useMutation({
    mutationFn: (input: { milestoneId: string; completed: boolean }) =>
      setMilestoneCompleted(input.milestoneId, input.completed),
    onSuccess: async () => {
      await refresh()
    },
    onError: (error) => toast.error('Could not update the milestone', getErrorMessage(error)),
  })

  const deleteMilestoneMutation = useMutation({
    mutationFn: (milestoneId: string) => deleteMilestone(milestoneId),
    onSuccess: async () => {
      await refresh()
      setDeletingMilestone(null)
      toast.success('Milestone removed')
    },
    onError: (error) => {
      setDeletingMilestone(null)
      toast.error('Could not remove the milestone', getErrorMessage(error))
    },
  })

  if (query.isLoading) return <LoadingState label="Opening your goal…" />

  if (query.isError || !goal) {
    const notFound = (query.error as { code?: string } | null)?.code === 'NOT_FOUND'
    return (
      <>
        <PageHeader eyebrow="Goal" title={notFound ? 'We couldn’t find that goal' : 'Goal'} />
        {notFound ? (
          <EmptyState
            icon={Target}
            title="It may have been deleted"
            description="Head back to your goals to see what you’re still working toward."
            action={
              <Button asChild colorPalette="teal" size="sm">
                <RouterLink to="/goals">Back to goals</RouterLink>
              </Button>
            }
          />
        ) : (
          <ErrorState description={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
        )}
      </>
    )
  }

  const isActive = goal.status === 'active'
  const isCompleted = goal.status === 'completed'
  const isArchived = goal.status === 'archived'
  const due = isActive ? formatDueDate(goal.targetDate) : null
  const overdue = Boolean(due?.includes('overdue'))
  const allMilestonesDone = milestones.length === 0 || doneCount === milestones.length
  const canConvert = isCompleted && !goal.convertedAchievementId
  const busy = completeMutation.isPending || reopenMutation.isPending || archiveMutation.isPending || deleteMutation.isPending

  function handleComplete() {
    if (!allMilestonesDone) {
      toast.info('Almost there', 'Tick off every milestone before marking this goal complete.')
      return
    }
    completeMutation.mutate()
  }

  return (
    <>
      <Box mb="5">
        <Button asChild variant="ghost" size="sm" color="fg.muted" ml="-2">
          <RouterLink to="/goals">
            <ArrowLeft size={16} /> All goals
          </RouterLink>
        </Button>
      </Box>

      {/* Overview card */}
      <Surface overflow="hidden" mb="6" position="relative">
        <Box
          h="6px"
          w="100%"
          css={{
            background: goal.category
              ? `linear-gradient(90deg, ${goal.category.color}, ${goal.category.color}55)`
              : 'linear-gradient(90deg, var(--chakra-colors-teal-600), var(--chakra-colors-orange-300))',
          }}
          aria-hidden="true"
        />
        <Box p={{ base: '5', md: '8' }}>
          <Flex direction={{ base: 'column', lg: 'row' }} gap="6" justify="space-between" align={{ base: 'stretch', lg: 'flex-start' }}>
            <VStack align="flex-start" gap="3" flex="1" minW="0">
              <HStack gap="2" wrap="wrap">
                {goal.category ? <CategoryChip category={goal.category} size="md" /> : null}
                {isCompleted ? (
                  <Pill bg="teal.subtle" color="teal.fg">
                    <CheckCircle2 size={12} /> Completed
                  </Pill>
                ) : isArchived ? (
                  <Pill bg="bg.muted" color="fg.muted">
                    <Archive size={12} /> Archived
                  </Pill>
                ) : (
                  <Pill bg="orange.subtle" color="orange.fg">
                    <CircleDot size={12} /> In progress
                  </Pill>
                )}
                {isActive && due ? (
                  <Pill bg={overdue ? 'bg.error' : 'bg.subtle'} color={overdue ? 'fg.error' : 'fg.muted'}>
                    <CalendarClock size={12} /> {due}
                  </Pill>
                ) : null}
              </HStack>

              <Heading
                as="h1"
                fontFamily="heading"
                fontWeight="500"
                fontSize={{ base: '2rem', md: '2.65rem' }}
                lineHeight="1.08"
                letterSpacing="-0.025em"
                color="fg"
              >
                {goal.title}
              </Heading>

              {goal.description ? (
                <Text fontSize={{ base: 'md', md: '1.04rem' }} color="fg.muted" lineHeight="1.75" whiteSpace="pre-wrap" maxW="680px" css={{ overflowWrap: 'anywhere' }}>
                  {goal.description}
                </Text>
              ) : null}

              <HStack gap="4" wrap="wrap" fontSize="xs" color="fg.subtle" pt="1">
                <Text as="span">Created {formatDate(goal.createdAt, 'MMM d, yyyy')}</Text>
                {goal.targetDate ? (
                  <>
                    <Text as="span">·</Text>
                    <Text as="span">Target {formatDateLong(goal.targetDate)}</Text>
                  </>
                ) : null}
                {goal.completedAt ? (
                  <>
                    <Text as="span">·</Text>
                    <Text as="span">Completed {formatDateLong(goal.completedAt)}</Text>
                  </>
                ) : null}
              </HStack>
            </VStack>

            {/* Progress dial */}
            <VStack gap="4" align={{ base: 'stretch', lg: 'flex-end' }} flexShrink={0}>
              <Box
                p="5"
                borderRadius="2xl"
                bg="bg.subtle"
                borderWidth="1px"
                borderColor="border.muted"
                textAlign="center"
                minW={{ lg: '220px' }}
              >
                <Text fontFamily="heading" fontSize="3.2rem" fontWeight="500" lineHeight="1" color="fg" fontVariantNumeric="tabular-nums">
                  {goal.progress}
                  <Text as="span" fontSize="1.4rem" color="fg.subtle" ml="0.5">
                    %
                  </Text>
                </Text>
                <Progress.Root value={goal.progress} size="sm" colorPalette="teal" shape="rounded" mt="3">
                  <Progress.Track bg="bg.muted">
                    <Progress.Range />
                  </Progress.Track>
                </Progress.Root>
                <Text fontSize="xs" color="fg.subtle" mt="2">
                  {milestones.length > 0
                    ? `${doneCount} of ${milestones.length} milestones done`
                    : goal.status === 'completed'
                      ? 'Goal complete'
                      : 'Updated by you'}
                </Text>
              </Box>

              <HStack gap="2" wrap="wrap" justify={{ base: 'flex-start', lg: 'flex-end' }}>
                <Button size="sm" variant="outline" onClick={() => openGoal(goal)} disabled={!online}>
                  <Pencil size={14} /> Edit
                </Button>
                {isActive ? (
                  <Button
                    size="sm"
                    colorPalette="teal"
                    onClick={handleComplete}
                    loading={completeMutation.isPending}
                    disabled={!online}
                  >
                    <CheckCircle2 size={14} /> Mark complete
                  </Button>
                ) : null}
                {isCompleted ? (
                  <Button size="sm" variant="outline" onClick={() => reopenMutation.mutate()} loading={reopenMutation.isPending} disabled={!online}>
                    <RotateCcw size={14} /> Reopen
                  </Button>
                ) : null}
                {!isArchived ? (
                  <Button size="sm" variant="ghost" color="fg.muted" onClick={() => archiveMutation.mutate(true)} loading={archiveMutation.isPending} disabled={!online}>
                    <Archive size={14} /> Archive
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => archiveMutation.mutate(false)} loading={archiveMutation.isPending} disabled={!online}>
                    <ArchiveRestore size={14} /> Restore
                  </Button>
                )}
                <IconButton
                  aria-label="Delete goal"
                  title="Delete goal"
                  size="sm"
                  variant="ghost"
                  color="fg.subtle"
                  _hover={{ color: 'fg.error', bg: 'bg.error' }}
                  onClick={() => setConfirmDelete(true)}
                  disabled={!online}
                >
                  <Trash2 size={15} />
                </IconButton>
              </HStack>
            </VStack>
          </Flex>

          {goal.convertedAchievementId ? (
            <Box mt="6" pt="5" borderTopWidth="1px" borderColor="border.muted">
              <Flex
                direction={{ base: 'column', sm: 'row' }}
                align={{ base: 'stretch', sm: 'center' }}
                justify="space-between"
                gap="3"
                bg="teal.subtle"
                borderRadius="xl"
                px="4"
                py="3.5"
                borderWidth="1px"
                borderColor="teal.200"
                _dark={{ bg: 'teal.950', borderColor: 'teal.800' }}
              >
                <HStack gap="3">
                  <Circle size="9" bg="teal.600" color="white" flexShrink={0}>
                    <Trophy size={16} aria-hidden="true" />
                  </Circle>
                  <Box>
                    <Text fontSize="sm" fontWeight="600" color="fg">
                      This goal is now an achievement
                    </Text>
                    <Text fontSize="xs" color="fg.muted" mt="0.5">
                      It lives on your timeline and trophy shelf with the rest of your wins.
                    </Text>
                  </Box>
                </HStack>
                <Button asChild size="sm" colorPalette="teal" flexShrink={0}>
                  <RouterLink to={`/achievements/${goal.convertedAchievementId}`}>View achievement</RouterLink>
                </Button>
              </Flex>
            </Box>
          ) : canConvert ? (
            <Box mt="6" pt="5" borderTopWidth="1px" borderColor="border.muted">
              <Flex
                direction={{ base: 'column', sm: 'row' }}
                align={{ base: 'stretch', sm: 'center' }}
                justify="space-between"
                gap="3"
                bg="bg.subtle"
                borderRadius="xl"
                px="4"
                py="3.5"
                borderWidth="1px"
                borderColor="border.muted"
              >
                <HStack gap="3" align="flex-start">
                  <Box color="orange.600" _dark={{ color: 'orange.300' }} mt="0.5">
                    <Trophy size={20} aria-hidden="true" />
                  </Box>
                  <Box>
                    <Text fontSize="sm" fontWeight="600" color="fg">
                      You did it — want to keep this win on your trophy shelf?
                    </Text>
                    <Text fontSize="xs" color="fg.muted" mt="0.5" lineHeight="1.55">
                      Turn this completed goal into an achievement. It appears on your timeline and counts toward badges.
                    </Text>
                  </Box>
                </HStack>
                <Button size="sm" colorPalette="teal" variant="solid" onClick={() => setConvertOpen(true)} disabled={!online} flexShrink={0}>
                  <Trophy size={14} /> Convert to achievement
                </Button>
              </Flex>
            </Box>
          ) : null}
        </Box>
      </Surface>

      <Box display="grid" gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1.35fr) minmax(0, 1fr)' }} gap={{ base: '6', lg: '7' }} alignItems="start">
        {/* Milestones */}
        <VStack align="stretch" gap="5" minW="0">
          <Surface p={{ base: '5', md: '6' }}>
            <Flex justify="space-between" align="center" gap="3" mb="1">
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.5rem">
                Milestones
              </Heading>
              {milestones.length > 0 ? (
                <Text fontSize="sm" color="fg.subtle" fontWeight="500">
                  {doneCount}/{milestones.length}
                </Text>
              ) : null}
            </Flex>
            <Text fontSize="sm" color="fg.muted" mb="4" lineHeight="1.6">
              {milestones.length > 0
                ? 'Progress is calculated from these steps. Tick one off whenever you finish it.'
                : 'Break this goal into a few concrete steps. Once you add a milestone, progress is tracked from them.'}
            </Text>

            {milestones.length > 0 ? (
              <VStack align="stretch" gap="2.5" mb="5">
                {milestones.map((milestone) => (
                  <MilestoneRow
                    key={milestone.id}
                    milestone={milestone}
                    disabled={!online || toggleMilestoneMutation.isPending}
                    onToggle={(completed) => toggleMilestoneMutation.mutate({ milestoneId: milestone.id, completed })}
                    onEdit={() => setEditingMilestone(milestone)}
                    onDelete={() => setDeletingMilestone(milestone)}
                  />
                ))}
              </VStack>
            ) : null}

            {user && id ? (
              <AddMilestoneForm
                userId={user.id}
                goalId={id}
                nextSortOrder={(milestones.reduce((max, m) => Math.max(max, m.sortOrder), 0) || 0) + 10}
                disabled={!online}
                onAdded={async () => {
                  await refresh()
                }}
              />
            ) : null}
          </Surface>

          {isActive && milestones.length === 0 ? (
            <ProgressUpdateCard
              key={`${goal.id}:${goal.progress}`}
              goalId={goal.id}
              initialProgress={goal.progress}
              disabled={!online}
              onUpdated={async () => {
                await refresh()
              }}
            />
          ) : null}
        </VStack>

        {/* History + details */}
        <VStack align="stretch" gap="5" minW="0">
          <Surface p={{ base: '5', md: '6' }}>
            <HStack gap="2" mb="1">
              <History size={17} color="var(--chakra-colors-fg-subtle)" aria-hidden="true" />
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.4rem">
                Progress history
              </Heading>
            </HStack>
            <Text fontSize="sm" color="fg.muted" mb="4" lineHeight="1.6">
              A record of how this goal has moved forward.
            </Text>
            {history.length === 0 ? (
              <Text fontSize="sm" color="fg.subtle" fontStyle="italic">
                Nothing logged yet. Update your progress or tick off a milestone and it will show up here.
              </Text>
            ) : (
              <Box position="relative" pl="5">
                <Box position="absolute" left="5px" top="8px" bottom="8px" w="1.5px" bg="border" aria-hidden="true" />
                <VStack align="stretch" gap="4">
                  {history.map((entry, index) => (
                    <Box key={entry.id} position="relative">
                      <Box
                        position="absolute"
                        left="-20px"
                        top="5px"
                        w="10px"
                        h="10px"
                        borderRadius="full"
                        bg={index === 0 ? 'teal.500' : 'bg.panel'}
                        borderWidth="2px"
                        borderColor={index === 0 ? 'teal.500' : 'border.emphasized'}
                        aria-hidden="true"
                      />
                      <Flex justify="space-between" align="baseline" gap="3">
                        <Text fontSize="sm" fontWeight="600" color="fg" lineHeight="1.5">
                          {entry.note || (entry.progress === 100 ? 'Progress updated' : 'Progress logged')}
                        </Text>
                        <Text fontSize="sm" fontWeight="700" color="teal.700" _dark={{ color: 'teal.300' }} fontVariantNumeric="tabular-nums" flexShrink={0}>
                          {entry.progress}%
                        </Text>
                      </Flex>
                      <Text fontSize="xs" color="fg.subtle" mt="0.5">
                        {formatTimestamp(entry.recordedAt)}
                      </Text>
                    </Box>
                  ))}
                </VStack>
              </Box>
            )}
          </Surface>

          <Surface p="5" bg="bg.subtle" boxShadow="none">
            <Text fontSize="sm" fontWeight="600" mb="3">
              Goal details
            </Text>
            <VStack align="stretch" gap="2.5" fontSize="sm">
              <Flex justify="space-between" gap="3">
                <Text color="fg.muted">Status</Text>
                <Text color="fg" fontWeight="500" textTransform="capitalize">
                  {goal.status === 'active' ? 'In progress' : goal.status}
                </Text>
              </Flex>
              <Flex justify="space-between" gap="3">
                <Text color="fg.muted">Category</Text>
                <Text color="fg" fontWeight="500" truncate>
                  {goal.category?.name ?? 'None'}
                </Text>
              </Flex>
              <Flex justify="space-between" gap="3">
                <Text color="fg.muted">Target date</Text>
                <Text color="fg" fontWeight="500">
                  {goal.targetDate ? formatDate(goal.targetDate, 'MMM d, yyyy') : 'Not set'}
                </Text>
              </Flex>
              <Flex justify="space-between" gap="3">
                <Text color="fg.muted">Created</Text>
                <Text color="fg" fontWeight="500">
                  {formatDate(goal.createdAt, 'MMM d, yyyy')}
                </Text>
              </Flex>
              {goal.completedAt ? (
                <Flex justify="space-between" gap="3">
                  <Text color="fg.muted">Completed</Text>
                  <Text color="fg" fontWeight="500">
                    {formatDate(goal.completedAt, 'MMM d, yyyy')}
                  </Text>
                </Flex>
              ) : null}
            </VStack>
          </Surface>

          {goal.category || isActive ? (
            <Surface p="5">
              <HStack gap="3" align="flex-start">
                <Box flexShrink={0} mt="0.5">
                  {goal.category ? (
                    <EntityIcon icon={goal.category.icon} color={goal.category.color} />
                  ) : (
                    <EntityIcon icon="target" color="#A96A1F" />
                  )}
                </Box>
                <Box>
                  <Text fontSize="sm" fontWeight="600" color="fg">
                    {isCompleted
                      ? 'Completed goals count toward your badges.'
                      : 'Small steps, logged often.'}
                  </Text>
                  <Text fontSize="sm" color="fg.muted" mt="1" lineHeight="1.6">
                    {isCompleted
                      ? 'Every completed goal adds to your “Goals completed” badges. Converting it to an achievement also adds it to your timeline.'
                      : 'Update progress whenever something changes — even a small move forward is worth recording. Every entry is kept in the history above.'}
                  </Text>
                </Box>
              </HStack>
            </Surface>
          ) : null}
        </VStack>
      </Box>

      {/* Dialogs */}
      <ConvertGoalDialog
        open={convertOpen}
        onOpenChange={setConvertOpen}
        goalId={goal.id}
        defaultTitle={goal.title}
        defaultDescription={goal.description}
        defaultCategoryId={goal.categoryId ?? ''}
        disabled={!online}
        onConverted={async (achievementId) => {
          await refresh()
          setConvertOpen(false)
          toast.success('Goal turned into an achievement', 'A well-earned place on your trophy shelf.')
          navigate(`/achievements/${achievementId}`)
        }}
      />

      <MilestoneEditDialog
        milestone={editingMilestone}
        onOpenChange={(open) => !open && setEditingMilestone(null)}
        onSaved={async () => {
          setEditingMilestone(null)
          await refresh()
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this goal?"
        description={`“${goal.title}” and its milestones and progress history will be permanently removed.${goal.convertedAchievementId ? ' The achievement created from it stays in your journal.' : ''} This can’t be undone.`}
        confirmLabel="Delete goal"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />

      <ConfirmDialog
        open={Boolean(deletingMilestone)}
        onOpenChange={(open) => !open && setDeletingMilestone(null)}
        title="Remove this milestone?"
        description={
          deletingMilestone
            ? `“${deletingMilestone.title}” will be removed and your goal’s progress recalculated.`
            : ''
        }
        confirmLabel="Remove milestone"
        loading={deleteMilestoneMutation.isPending}
        onConfirm={() => deletingMilestone && deleteMilestoneMutation.mutate(deletingMilestone.id)}
      />

      {busy && !isArchived && archiveMutation.isPending ? (
        <Box position="fixed" bottom="4" left="50%" transform="translateX(-50%)" zIndex="toast">
          <HStack bg="bg.panel" borderWidth="1px" borderColor="border" borderRadius="full" px="4" py="2" boxShadow="lift" gap="2">
            <Spinner size="xs" color="teal.500" />
            <Text fontSize="sm">Updating…</Text>
          </HStack>
        </Box>
      ) : null}
    </>
  )
}

// ---------------------------------------------------------------------------
// Milestone row
// ---------------------------------------------------------------------------

function MilestoneRow({
  milestone,
  disabled,
  onToggle,
  onEdit,
  onDelete,
}: {
  milestone: GoalMilestone
  disabled: boolean
  onToggle: (completed: boolean) => void
  onEdit: () => void
  onDelete: () => void
}) {
  const done = milestone.isCompleted
  const due = !done ? formatDueDate(milestone.dueDate) : null
  const overdue = Boolean(due?.includes('overdue'))

  return (
    <Flex
      align="center"
      gap="3"
      px="3.5"
      py="3"
      borderRadius="xl"
      borderWidth="1px"
      borderColor={done ? 'teal.200' : 'border'}
      bg={done ? 'teal.subtle' : 'bg.subtle'}
      _dark={{ bg: done ? 'teal.950' : 'bg.subtle', borderColor: done ? 'teal.800' : 'border' }}
      transition="background 140ms ease, border-color 140ms ease"
    >
      <Box
        as="button"
        onClick={() => !disabled && onToggle(!done)}
        aria-pressed={done}
        aria-label={done ? `Mark milestone incomplete: ${milestone.title}` : `Mark milestone complete: ${milestone.title}`}
        aria-disabled={disabled || undefined}
        w="24px"
        h="24px"
        flexShrink={0}
        borderRadius="7px"
        borderWidth="2px"
        borderColor={done ? 'teal.600' : 'border.emphasized'}
        bg={done ? 'teal.600' : 'bg.panel'}
        color="white"
        display="flex"
        alignItems="center"
        justifyContent="center"
        opacity={disabled ? 0.6 : 1}
        cursor={disabled ? 'not-allowed' : 'pointer'}
        transition="all 140ms ease"
        _hover={disabled ? undefined : { borderColor: 'teal.500' }}
      >
        {done ? <Check size={14} strokeWidth={3.2} aria-hidden="true" /> : null}
      </Box>

      <Box flex="1" minW="0">
        <Text
          fontSize="sm"
          fontWeight={done ? '500' : '600'}
          color={done ? 'fg.muted' : 'fg'}
          textDecoration={done ? 'line-through' : undefined}
          lineHeight="1.4"
          css={{ overflowWrap: 'anywhere' }}
        >
          {milestone.title}
        </Text>
        <HStack gap="2" mt="0.5" fontSize="xs" color="fg.subtle" wrap="wrap">
          {milestone.dueDate ? (
            <Text as="span" color={overdue ? 'fg.error' : undefined} fontWeight={overdue ? '600' : undefined}>
              <Flag size={11} style={{ display: 'inline', marginRight: 4, verticalAlign: '-1px' }} aria-hidden="true" />
              {done
                ? `Due ${formatDate(milestone.dueDate, 'MMM d')}`
                : `${due} · ${formatDate(milestone.dueDate, 'MMM d')}`}
            </Text>
          ) : null}
          {done && milestone.completedAt ? (
            <Text as="span">Completed {formatDate(milestone.completedAt, 'MMM d, yyyy')}</Text>
          ) : null}
        </HStack>
      </Box>

      <HStack gap="0.5" flexShrink={0}>
        <IconButton aria-label={`Edit milestone ${milestone.title}`} title="Edit milestone" size="xs" variant="ghost" color="fg.subtle" onClick={onEdit} disabled={disabled}>
          <Pencil size={13} />
        </IconButton>
        <IconButton
          aria-label={`Delete milestone ${milestone.title}`}
          title="Remove milestone"
          size="xs"
          variant="ghost"
          color="fg.subtle"
          _hover={{ color: 'fg.error', bg: 'bg.error' }}
          onClick={onDelete}
          disabled={disabled}
        >
          <Trash2 size={13} />
        </IconButton>
      </HStack>
    </Flex>
  )
}

// ---------------------------------------------------------------------------
// Add milestone form
// ---------------------------------------------------------------------------

function AddMilestoneForm({
  userId,
  goalId,
  nextSortOrder,
  disabled,
  onAdded,
}: {
  userId: string
  goalId: string
  nextSortOrder: number
  disabled: boolean
  onAdded: () => Promise<void>
}) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: () =>
      addMilestone(goalId, userId, {
        title,
        dueDate: dueDate || null,
        sortOrder: nextSortOrder,
      }),
    onSuccess: async () => {
      setTitle('')
      setDueDate('')
      setError(null)
      await onAdded()
      await queryClient.invalidateQueries({ queryKey: qk.goal(goalId) })
      toast.success('Milestone added', 'Progress now follows your milestones.')
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  function submit() {
    const clean = title.trim()
    if (!clean) {
      setError('Give the milestone a short name.')
      return
    }
    if (clean.length > 160) {
      setError('Keep milestone names under 160 characters.')
      return
    }
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      setError('Use a valid due date.')
      return
    }
    setError(null)
    mutation.mutate()
  }

  return (
    <Box borderTopWidth="1px" borderColor="border.muted" pt="4">
      <Text fontSize="sm" fontWeight="600" mb="2.5">
        Add a milestone
      </Text>
      <Flex gap="2" direction={{ base: 'column', sm: 'row' }}>
        <Input
          placeholder="e.g. Run 5K without stopping"
          value={title}
          maxLength={160}
          onChange={(event) => {
            setTitle(event.target.value)
            if (error) setError(null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              submit()
            }
          }}
          aria-label="New milestone title"
          flex="1"
        />
        <Input
          type="date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
          aria-label="New milestone due date"
          w={{ base: '100%', sm: '168px' }}
          flexShrink={0}
        />
        <Button
          colorPalette="teal"
          variant="outline"
          onClick={submit}
          loading={mutation.isPending}
          disabled={disabled}
          flexShrink={0}
        >
          <Plus size={15} /> Add
        </Button>
      </Flex>
      {error ? (
        <Text fontSize="xs" color="fg.error" mt="1.5">
          {error}
        </Text>
      ) : (
        <Text fontSize="xs" color="fg.subtle" mt="1.5">
          Optional due date. Milestones can be reordered naturally by completing them in any order.
        </Text>
      )}
    </Box>
  )
}

// ---------------------------------------------------------------------------
// Manual progress update (goals without milestones)
// ---------------------------------------------------------------------------

function ProgressUpdateCard({
  goalId,
  initialProgress,
  disabled,
  onUpdated,
}: {
  goalId: string
  initialProgress: number
  disabled: boolean
  onUpdated: () => Promise<void>
}) {
  const [progress, setProgress] = useState(initialProgress)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Keep in sync if the goal changes underneath us (e.g. after reopen).
  useEffect(() => {
    setProgress(initialProgress)
  }, [initialProgress])

  const mutation = useMutation({
    mutationFn: () => setGoalProgress(goalId, progress, note || null),
    onSuccess: async () => {
      setNote('')
      setError(null)
      await onUpdated()
      toast.success('Progress updated', `Logged at ${progress}%.`)
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const changed = progress !== initialProgress || note.trim().length > 0

  return (
    <Surface p={{ base: '5', md: '6' }}>
      <HStack gap="2" mb="1">
        <TrendingUp size={17} color="var(--chakra-colors-fg-subtle)" aria-hidden="true" />
        <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.4rem">
          Update progress
        </Heading>
      </HStack>
      <Text fontSize="sm" color="fg.muted" mb="4" lineHeight="1.6">
        Move the slider to where you are now. Add a short note so future-you remembers what changed.
      </Text>

      <VStack align="stretch" gap="4">
        <Box>
          <Flex justify="space-between" align="baseline" mb="2">
            <Text fontSize="sm" color="fg.muted">
              Progress
            </Text>
            <Text fontFamily="heading" fontSize="1.9rem" fontWeight="500" color="fg" lineHeight="1" fontVariantNumeric="tabular-nums">
              {progress}%
            </Text>
          </Flex>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={progress}
            onChange={(event) => setProgress(Number(event.target.value))}
            style={{ width: '100%', accentColor: 'var(--chakra-colors-teal-600)', cursor: 'pointer' }}
            aria-label="Goal progress percentage"
          />
          <Flex justify="space-between" mt="1" fontSize="xs" color="fg.subtle">
            <Text>Just starting</Text>
            <Text>Halfway</Text>
            <Text>Done</Text>
          </Flex>
        </Box>

        <Field.Root>
          <Field.Label htmlFor="goal-progress-note">
            Note <Text as="span" color="fg.subtle" fontWeight="400">· optional</Text>
          </Field.Label>
          <Textarea
            id="goal-progress-note"
            rows={2}
            maxLength={280}
            placeholder="e.g. Finished week 3 of the training plan."
            value={note}
            onChange={(event) => {
              setNote(event.target.value)
              if (error) setError(null)
            }}
          />
        </Field.Root>

        {error ? <InlineError>{error}</InlineError> : null}

        <Button
          colorPalette="teal"
          onClick={() => mutation.mutate()}
          loading={mutation.isPending}
          disabled={disabled || !changed}
          alignSelf="flex-start"
        >
          <TrendingUp size={15} /> Log progress
        </Button>
      </VStack>
    </Surface>
  )
}

// ---------------------------------------------------------------------------
// Edit milestone dialog
// ---------------------------------------------------------------------------

function MilestoneEditDialog({
  milestone,
  onOpenChange,
  onSaved,
}: {
  milestone: GoalMilestone | null
  onOpenChange: (open: boolean) => void
  onSaved: () => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!milestone) return
    setTitle(milestone.title)
    setDueDate(milestone.dueDate ?? '')
    setError(null)
  }, [milestone])

  const mutation = useMutation({
    mutationFn: () => updateMilestone(milestone!.id, { title, dueDate: dueDate || null }),
    onSuccess: async () => {
      toast.success('Milestone updated')
      await onSaved()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  function submit() {
    const clean = title.trim()
    if (!clean) {
      setError('Give the milestone a short name.')
      return
    }
    if (clean.length > 160) {
      setError('Keep milestone names under 160 characters.')
      return
    }
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      setError('Use a valid due date.')
      return
    }
    setError(null)
    mutation.mutate()
  }

  return (
    <AppDialog
      open={Boolean(milestone)}
      onOpenChange={(open) => {
        if (!mutation.isPending) onOpenChange(open)
      }}
      title="Edit milestone"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button colorPalette="teal" onClick={submit} loading={mutation.isPending} loadingText="Saving…">
            Save milestone
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="4">
        <Field.Root invalid={Boolean(error && !title.trim())} required>
          <Field.Label htmlFor="edit-milestone-title">Title</Field.Label>
          <Input
            id="edit-milestone-title"
            value={title}
            maxLength={160}
            onChange={(event) => {
              setTitle(event.target.value)
              if (error) setError(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                submit()
              }
            }}
            autoFocus
          />
        </Field.Root>
        <Field.Root>
          <Field.Label htmlFor="edit-milestone-due">
            Due date <Text as="span" color="fg.subtle" fontWeight="400">· optional</Text>
          </Field.Label>
          <Input id="edit-milestone-due" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </Field.Root>
        {error ? <InlineError>{error}</InlineError> : null}
      </VStack>
    </AppDialog>
  )
}

// ---------------------------------------------------------------------------
// Convert goal to achievement dialog
// ---------------------------------------------------------------------------

const convertSchema = z.object({
  categoryId: z.string().min(1, 'Choose a category for this achievement.'),
  title: z.string().trim().min(1, 'Give the achievement a title.').max(160, 'Keep the title under 160 characters.'),
  description: z.string().trim().max(5000, 'Keep the story under 5000 characters.'),
  achievedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the date you completed it.')
    .refine((value) => value <= todayIso(), 'The date can’t be in the future.'),
})

function ConvertGoalDialog({
  open,
  onOpenChange,
  goalId,
  defaultTitle,
  defaultDescription,
  defaultCategoryId,
  disabled,
  onConverted,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  goalId: string
  defaultTitle: string
  defaultDescription: string
  defaultCategoryId: string
  disabled: boolean
  onConverted: (achievementId: string) => Promise<void>
}) {
  const categoriesQuery = useCategories()
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])
  const [categoryId, setCategoryId] = useState(defaultCategoryId)
  const [title, setTitle] = useState(defaultTitle)
  const [description, setDescription] = useState(defaultDescription)
  const [achievedOn, setAchievedOn] = useState(todayIso())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setCategoryId(defaultCategoryId)
    setTitle(defaultTitle)
    setDescription(defaultDescription)
    setAchievedOn(todayIso())
    setErrors({})
    setFormError(null)
  }, [open, defaultCategoryId, defaultTitle, defaultDescription])

  const mutation = useMutation({
    mutationFn: () =>
      convertGoalToAchievement({
        goalId,
        categoryId,
        achievedOn,
        title,
        description,
      }),
    onSuccess: async (achievementId) => {
      await onConverted(achievementId)
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  })

  function submit() {
    const result = convertSchema.safeParse({ categoryId, title, description, achievedOn })
    if (!result.success) {
      const next: Record<string, string> = {}
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? 'form')
        if (!next[key]) next[key] = issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    setFormError(null)
    mutation.mutate()
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) onOpenChange(next)
      }}
      title="Turn this goal into an achievement"
      description="We’ll create an achievement from this goal. You can edit its photos and story afterwards like any other achievement."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button colorPalette="teal" onClick={submit} loading={mutation.isPending} loadingText="Converting…" disabled={disabled}>
            <Trophy size={15} /> Create achievement
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="4">
        {formError ? <InlineError>{formError}</InlineError> : null}

        <Field.Root invalid={Boolean(errors.title)} required>
          <Field.Label htmlFor="convert-title">Achievement title</Field.Label>
          <Input
            id="convert-title"
            value={title}
            maxLength={160}
            onChange={(event) => setTitle(event.target.value)}
            autoFocus
          />
          <Field.ErrorText>{errors.title}</Field.ErrorText>
        </Field.Root>

        <Flex gap="4" direction={{ base: 'column', sm: 'row' }}>
          <Field.Root invalid={Boolean(errors.categoryId)} required flex="1">
            <Field.Label htmlFor="convert-category">Category</Field.Label>
            {categoriesQuery.isLoading ? (
              <Flex justify="center" py="2">
                <Spinner size="sm" color="teal.500" />
              </Flex>
            ) : (
              <NativeSelect.Root>
                <NativeSelect.Field
                  id="convert-category"
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                >
                  <option value="">Choose a category…</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            )}
            <Field.ErrorText>{errors.categoryId}</Field.ErrorText>
          </Field.Root>

          <Field.Root invalid={Boolean(errors.achievedOn)} required flex="1">
            <Field.Label htmlFor="convert-date">Date achieved</Field.Label>
            <Input
              id="convert-date"
              type="date"
              max={todayIso()}
              value={achievedOn}
              onChange={(event) => setAchievedOn(event.target.value)}
            />
            <Field.ErrorText>{errors.achievedOn}</Field.ErrorText>
          </Field.Root>
        </Flex>

        <Field.Root invalid={Boolean(errors.description)}>
          <Field.Label htmlFor="convert-description">
            Story <Text as="span" color="fg.subtle" fontWeight="400">· optional</Text>
          </Field.Label>
          <Textarea
            id="convert-description"
            rows={4}
            maxLength={5000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <Field.HelperText>Carried over from your goal. Edit it to tell the story of how you got here.</Field.HelperText>
          <Field.ErrorText>{errors.description}</Field.ErrorText>
        </Field.Root>
      </VStack>
    </AppDialog>
  )
}
