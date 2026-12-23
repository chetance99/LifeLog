import { useEffect, useState } from 'react'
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
  SimpleGrid,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Award, Check, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link as RouterLink } from 'react-router-dom'
import { z } from 'zod'
import { AchievementTabs } from '@/features/achievements/AchievementTabs'
import {
  AppDialog,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  InlineError,
  PageHeader,
  Pill,
  Surface,
} from '@/components/ui/primitives'
import { hexAlpha } from '@/components/ui/EntityBits'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/features/auth/AuthProvider'
import { useBadges } from '@/hooks/queries'
import {
  BADGE_ICON_CHOICES,
  CATEGORY_COLOR_CHOICES,
  METRIC_HINTS,
  METRIC_LABELS,
  resolveIcon,
} from '@/lib/constants'
import { invalidateContent, qk } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { formatDate } from '@/lib/utils'
import { createCustomBadge, deleteCustomBadge, updateCustomBadge, type CustomBadgeInput } from '@/services/badges'
import type { Badge, MetricKey } from '@/types/domain'

const METRIC_KEYS = Object.keys(METRIC_LABELS) as MetricKey[]

const badgeSchema = z.object({
  name: z.string().trim().min(1, 'Give your badge a name.').max(80, 'Keep the name under 80 characters.'),
  description: z.string().trim().max(400, 'Keep the description under 400 characters.'),
  icon: z.string().min(1),
  color: z.string().min(1),
  metric: z.enum(METRIC_KEYS as [MetricKey, ...MetricKey[]]),
  threshold: z
    .string()
    .trim()
    .refine((value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 1_000_000, 'Enter a whole number from 1 to 1,000,000.'),
})
type BadgeFormValues = z.infer<typeof badgeSchema>

export function BadgesPage() {
  const query = useBadges()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Badge | null>(null)
  const [deleting, setDeleting] = useState<Badge | null>(null)
  const queryClient = useQueryClient()

  const deleteMutation = useMutation({
    mutationFn: (badgeId: string) => deleteCustomBadge(badgeId),
    onSuccess: async () => {
      await invalidateContent(queryClient)
      await queryClient.invalidateQueries({ queryKey: qk.badges })
      toast.success('Custom badge deleted')
      setDeleting(null)
    },
    onError: (error) => {
      toast.error('Could not delete the badge', getErrorMessage(error))
      setDeleting(null)
    },
  })

  const badges = query.data ?? []
  const earned = badges.filter((badge) => badge.earnedAt !== null).sort((a, b) => (b.earnedAt ?? '').localeCompare(a.earnedAt ?? ''))
  const inProgress = badges
    .filter((badge) => badge.earnedAt === null)
    .sort((a, b) => {
      const pa = Math.min(1, a.currentValue / a.threshold)
      const pb = Math.min(1, b.currentValue / b.threshold)
      if (pb !== pa) return pb - pa
      return a.threshold - b.threshold
    })
  const custom = badges.filter((badge) => !badge.isSystem)

  return (
    <>
      <PageHeader
        eyebrow="Achievements"
        title="Badges & milestones"
        description="Badges are awarded automatically as your record grows — plus any personal milestones you want to celebrate."
        actions={
          <Button
            colorPalette="teal"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus size={17} /> Create custom badge
          </Button>
        }
      />

      <AchievementTabs active="badges" />

      {query.isLoading ? (
        <BadgeSkeleton />
      ) : query.isError ? (
        <ErrorState
          title="Badges could not be loaded"
          description={getErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : badges.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No badges available"
          description="Apply the database seed migration to load the built-in badges, or create a custom badge of your own."
          action={
            <Button colorPalette="teal" size="sm" onClick={() => setFormOpen(true)}>
              <Plus size={15} /> Create custom badge
            </Button>
          }
        />
      ) : (
        <VStack align="stretch" gap={{ base: '8', lg: '10' }}>
          <Surface p={{ base: '5', md: '6' }} bg="linear-gradient(135deg, var(--chakra-colors-teal-900), var(--chakra-colors-teal-950))" color="white" borderColor="transparent" _dark={{ bg: 'linear-gradient(135deg, #16241f, #0c1411)' }}>
            <Flex direction={{ base: 'column', sm: 'row' }} align={{ base: 'flex-start', sm: 'center' }} justify="space-between" gap="4">
              <Box>
                <HStack gap="2.5" mb="2">
                  <Award size={20} color="var(--chakra-colors-orange-300)" aria-hidden="true" />
                  <Text fontSize="sm" fontWeight="600" letterSpacing="0.06em" textTransform="uppercase" color="orange.200">
                    Your collection
                  </Text>
                </HStack>
                <Heading as="h2" fontFamily="heading" fontWeight="400" fontSize={{ base: '1.8rem', md: '2.2rem' }} lineHeight="1.15" color="white">
                  {earned.length} of {badges.length} badges earned
                </Heading>
                <Text color="teal.100" fontSize="sm" mt="1.5" opacity="0.85">
                  {inProgress.length > 0
                    ? `${inProgress.length} ${inProgress.length === 1 ? 'badge is' : 'badges are'} waiting for you — keep going.`
                    : 'You’ve collected every badge here. Time to dream up a new one?'}
                </Text>
              </Box>
              <Circle size="20" bg="whiteAlpha.100" color="orange.300" borderWidth="1px" borderColor="whiteAlpha.200" flexShrink={0}>
                <Text fontFamily="heading" fontSize="1.9rem" lineHeight="1">
                  {Math.round((earned.length / badges.length) * 100)}%
                </Text>
              </Circle>
            </Flex>
          </Surface>

          <Box as="section">
            <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.5rem" mb="1">
              Earned
            </Heading>
            <Text fontSize="sm" color="fg.muted" mb="4">
              Once earned, a badge is yours for good.
            </Text>
            {earned.length === 0 ? (
              <EmptyState
                icon={Award}
                title="Your first badge is closer than you think"
                description="Record an achievement or write a journal entry and badges will start appearing here automatically."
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
              <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap="4">
                {earned.map((badge) => (
                  <BadgeCard
                    key={badge.id}
                    badge={badge}
                    onEdit={() => {
                      setEditing(badge)
                      setFormOpen(true)
                    }}
                    onDelete={() => setDeleting(badge)}
                  />
                ))}
              </SimpleGrid>
            )}
          </Box>

          {inProgress.length > 0 ? (
            <Box as="section">
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.5rem" mb="1">
                In progress
              </Heading>
              <Text fontSize="sm" color="fg.muted" mb="4">
                A little more to go. Progress updates automatically whenever you add to your journal.
              </Text>
              <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap="4">
                {inProgress.map((badge) => (
                  <BadgeCard
                    key={badge.id}
                    badge={badge}
                    onEdit={
                      badge.isSystem
                        ? undefined
                        : () => {
                            setEditing(badge)
                            setFormOpen(true)
                          }
                    }
                    onDelete={badge.isSystem ? undefined : () => setDeleting(badge)}
                  />
                ))}
              </SimpleGrid>
            </Box>
          ) : null}

          <Surface p="5" bg="bg.subtle" boxShadow="none">
            <Text fontSize="sm" fontWeight="600" mb="1.5">
              How badges work
            </Text>
            <VStack align="flex-start" gap="1.5" fontSize="sm" color="fg.muted" lineHeight="1.6">
              <Text>
                LifeLog checks your progress in the database whenever you save an achievement, complete a goal, or write
                a journal entry. When you cross a threshold, the badge is awarded automatically.
              </Text>
              <Text>
                Reading, fitness, career, travel and learning badges add up the “counts as” quantity on achievements in
                matching categories. You can create your own categories and custom badges to track whatever matters to
                you.
              </Text>
              {custom.length > 0 ? (
                <Text fontSize="xs" color="fg.subtle">
                  {custom.length} custom {custom.length === 1 ? 'badge' : 'badges'} · earned badges are never revoked, even if source entries are deleted.
                </Text>
              ) : null}
            </VStack>
          </Surface>
        </VStack>
      )}

      <BadgeFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditing(null)
        }}
        badge={editing}
        onSaved={() => {
          void invalidateContent(queryClient)
          void queryClient.invalidateQueries({ queryKey: qk.badges })
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this custom badge?"
        description={
          deleting
            ? `“${deleting.name}” will be removed from your badge collection. This can’t be undone.`
            : ''
        }
        confirmLabel="Delete badge"
        loading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
      />
    </>
  )
}

function BadgeSkeleton() {
  return (
    <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap="4" aria-label="Loading badges" role="status">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Box key={i} h="178px" bg="bg.panel" borderWidth="1px" borderColor="border" borderRadius="2xl" className="ll-pulse" />
      ))}
    </SimpleGrid>
  )
}

function BadgeCard({
  badge,
  onEdit,
  onDelete,
}: {
  badge: Badge
  onEdit?: () => void
  onDelete?: () => void
}) {
  const earned = badge.earnedAt !== null
  const Icon = resolveIcon(badge.icon)
  const progress = Math.min(100, Math.round((badge.currentValue / Math.max(1, badge.threshold)) * 100))

  return (
    <Surface p="5" position="relative" display="flex" flexDirection="column" gap="3" opacity={earned ? 1 : 0.92}>
      <HStack align="flex-start" justify="space-between" gap="3">
        <Box position="relative" flexShrink={0}>
          <Circle
            size="14"
            style={{
              backgroundColor: earned ? hexAlpha(badge.color, 0.16) : 'var(--chakra-colors-bg-muted)',
              color: earned ? badge.color : 'var(--chakra-colors-fg-subtle)',
            }}
          >
            <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
          </Circle>
          {earned ? (
            <Circle size="6" position="absolute" bottom="-1" right="-1" bg="teal.600" color="white" borderWidth="2px" borderColor="bg.panel">
              <Check size={12} strokeWidth={3} aria-hidden="true" />
            </Circle>
          ) : (
            <Circle size="6" position="absolute" bottom="-1" right="-1" bg="bg.panel" color="fg.subtle" borderWidth="2px" borderColor="bg.panel">
              <Lock size={11} aria-hidden="true" />
            </Circle>
          )}
        </Box>
        <HStack gap="1">
          {badge.isSystem ? (
            <Pill bg="bg.subtle" color="fg.subtle">
              Built-in
            </Pill>
          ) : (
            <Pill bg="teal.subtle" color="teal.fg">
              Custom
            </Pill>
          )}
          {onEdit ? (
            <IconButton
              aria-label={`Edit badge ${badge.name}`}
              variant="ghost"
              size="xs"
              color="fg.subtle"
              onClick={onEdit}
            >
              <Pencil size={13} />
            </IconButton>
          ) : null}
          {onDelete ? (
            <IconButton
              aria-label={`Delete badge ${badge.name}`}
              variant="ghost"
              size="xs"
              color="fg.subtle"
              _hover={{ color: 'fg.error', bg: 'bg.error' }}
              onClick={onDelete}
            >
              <Trash2 size={13} />
            </IconButton>
          ) : null}
        </HStack>
      </HStack>

      <Box flex="1">
        <Text fontFamily="heading" fontSize="1.25rem" fontWeight="500" lineHeight="1.25" color="fg">
          {badge.name}
        </Text>
        <Text fontSize="sm" color="fg.muted" mt="1" lineHeight="1.55">
          {badge.description || 'A personal milestone worth celebrating.'}
        </Text>
      </Box>

      {earned ? (
        <HStack justify="space-between" align="center" pt="3" borderTopWidth="1px" borderColor="border.muted">
          <Text fontSize="xs" color="fg.subtle">
            Earned {badge.earnedAt ? formatDate(badge.earnedAt, 'MMM d, yyyy') : ''}
          </Text>
          <Text fontSize="xs" color="fg.subtle">
            {METRIC_LABELS[badge.metric]} · {badge.threshold}
          </Text>
        </HStack>
      ) : (
        <Box pt="1">
          <Flex justify="space-between" fontSize="xs" color="fg.muted" mb="1.5">
            <Text>{METRIC_LABELS[badge.metric]}</Text>
            <Text fontWeight="600" fontVariantNumeric="tabular-nums" color="fg">
              {Math.min(badge.currentValue, badge.threshold)} / {badge.threshold}
            </Text>
          </Flex>
          <Progress.Root value={progress} size="sm" colorPalette="teal" shape="rounded">
            <Progress.Track bg="bg.muted">
              <Progress.Range />
            </Progress.Track>
          </Progress.Root>
          <Text fontSize="xs" color="fg.subtle" mt="1.5">
            {Math.max(0, badge.threshold - badge.currentValue)} to go
          </Text>
        </Box>
      )}
    </Surface>
  )
}

function BadgeFormDialog({
  open,
  onOpenChange,
  badge,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  badge: Badge | null
  onSaved: () => void
}) {
  const { user } = useAuth()
  const [values, setValues] = useState<BadgeFormValues>({
    name: '',
    description: '',
    icon: 'award',
    color: CATEGORY_COLOR_CHOICES[0],
    metric: 'achievements_total',
    threshold: '5',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setFormError(null)
    if (badge) {
      setValues({
        name: badge.name,
        description: badge.description,
        icon: badge.icon,
        color: badge.color,
        metric: badge.metric,
        threshold: String(badge.threshold),
      })
    } else {
      setValues({
        name: '',
        description: '',
        icon: 'award',
        color: CATEGORY_COLOR_CHOICES[Math.floor(Math.random() * CATEGORY_COLOR_CHOICES.length)],
        metric: 'achievements_total',
        threshold: '5',
      })
    }
  }, [open, badge])

  const mutation = useMutation({
    mutationFn: async (input: CustomBadgeInput) => {
      if (!user) throw new Error('You need to be signed in.')
      if (badge) await updateCustomBadge(badge.id, input)
      else await createCustomBadge(user.id, input)
    },
    onSuccess: () => {
      onSaved()
      toast.success(badge ? 'Custom badge updated' : 'Custom badge created', badge ? undefined : 'It will be awarded automatically when you reach the threshold.')
      onOpenChange(false)
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  })

  function patch(next: Partial<BadgeFormValues>) {
    setValues((prev) => ({ ...prev, ...next }))
    setFormError(null)
  }

  function submit() {
    const result = badgeSchema.safeParse(values)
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
    mutation.mutate({
      name: result.data.name,
      description: result.data.description,
      icon: result.data.icon,
      color: result.data.color,
      metric: result.data.metric,
      threshold: Math.round(Number(result.data.threshold)),
    })
  }

  const PreviewIcon = resolveIcon(values.icon)
  const previewThreshold = Number(values.threshold) || 1

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) onOpenChange(next)
      }}
      title={badge ? 'Edit custom badge' : 'Create a custom badge'}
      description="Design a milestone that matters to you. LifeLog will track it and award it automatically."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button colorPalette="teal" onClick={submit} loading={mutation.isPending} loadingText="Saving…">
            {badge ? 'Save badge' : 'Create badge'}
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="4">
        {formError ? <InlineError>{formError}</InlineError> : null}

        <Flex gap="4" align="center" bg="bg.subtle" borderRadius="xl" p="4">
          <Circle size="14" flexShrink={0} style={{ backgroundColor: hexAlpha(values.color, 0.16), color: values.color }}>
            <PreviewIcon size={26} strokeWidth={1.9} aria-hidden="true" />
          </Circle>
          <Box minW="0">
            <Text fontFamily="heading" fontSize="1.2rem" fontWeight="500" color="fg" lineClamp={1}>
              {values.name.trim() || 'Your badge name'}
            </Text>
            <Text fontSize="xs" color="fg.muted" mt="0.5" lineClamp={2}>
              {METRIC_LABELS[values.metric]} · target {previewThreshold}
            </Text>
          </Box>
        </Flex>

        <Field.Root invalid={Boolean(errors.name)} required>
          <Field.Label htmlFor="badge-name">Name</Field.Label>
          <Input
            id="badge-name"
            placeholder="e.g. Early riser, 30 days"
            maxLength={80}
            value={values.name}
            onChange={(event) => patch({ name: event.target.value })}
          />
          <Field.ErrorText>{errors.name}</Field.ErrorText>
        </Field.Root>

        <Field.Root invalid={Boolean(errors.description)}>
          <Field.Label htmlFor="badge-description">
            Description{' '}
            <Text as="span" color="fg.subtle" fontWeight="400">
              · optional
            </Text>
          </Field.Label>
          <Textarea
            id="badge-description"
            rows={2}
            placeholder="What does earning this badge mean to you?"
            maxLength={400}
            value={values.description}
            onChange={(event) => patch({ description: event.target.value })}
          />
          <Field.ErrorText>{errors.description}</Field.ErrorText>
        </Field.Root>

        <Flex gap="4" direction={{ base: 'column', sm: 'row' }}>
          <Field.Root invalid={Boolean(errors.metric)} flex="1">
            <Field.Label htmlFor="badge-metric">Measure progress by</Field.Label>
            <NativeSelect.Root>
              <NativeSelect.Field
                id="badge-metric"
                value={values.metric}
                onChange={(event) => patch({ metric: event.target.value as MetricKey })}
              >
                {METRIC_KEYS.map((metric) => (
                  <option key={metric} value={metric}>
                    {METRIC_LABELS[metric]}
                  </option>
                ))}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
            <Field.HelperText>{METRIC_HINTS[values.metric]}</Field.HelperText>
            <Field.ErrorText>{errors.metric}</Field.ErrorText>
          </Field.Root>

          <Field.Root invalid={Boolean(errors.threshold)} required w={{ base: '100%', sm: '150px' }}>
            <Field.Label htmlFor="badge-threshold">Target</Field.Label>
            <Input
              id="badge-threshold"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000000}
              value={values.threshold}
              onChange={(event) => patch({ threshold: event.target.value })}
            />
            <Field.ErrorText>{errors.threshold}</Field.ErrorText>
          </Field.Root>
        </Flex>

        <Field.Root>
          <Field.Label>Icon</Field.Label>
          <SimpleGrid columns={8} gap="2" role="radiogroup" aria-label="Badge icon">
            {BADGE_ICON_CHOICES.map((iconName) => {
              const Icon = resolveIcon(iconName)
              const selected = values.icon === iconName
              return (
                <Box
                  key={iconName}
                  as="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={iconName.replace(/-/g, ' ')}
                  onClick={() => patch({ icon: iconName })}
                  w="38px"
                  h="38px"
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  borderRadius="lg"
                  borderWidth={selected ? '2px' : '1px'}
                  borderColor={selected ? 'teal.500' : 'border'}
                  bg={selected ? 'teal.subtle' : 'bg.subtle'}
                  color={selected ? 'teal.fg' : 'fg.muted'}
                >
                  <Icon size={17} />
                </Box>
              )
            })}
          </SimpleGrid>
        </Field.Root>

        <Field.Root>
          <Field.Label>Colour</Field.Label>
          <HStack gap="2.5" wrap="wrap" role="radiogroup" aria-label="Badge colour">
            {CATEGORY_COLOR_CHOICES.map((color) => {
              const selected = values.color === color
              return (
                <Box
                  key={color}
                  as="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`Colour ${color}`}
                  onClick={() => patch({ color })}
                  w="30px"
                  h="30px"
                  borderRadius="full"
                  bg={color}
                  borderWidth="2px"
                  borderColor="bg.panel"
                  outline={selected ? `2px solid ${color}` : 'none'}
                  outlineOffset="1px"
                />
              )
            })}
          </HStack>
        </Field.Root>
      </VStack>
    </AppDialog>
  )
}
