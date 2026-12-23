import { useEffect, useMemo, useState } from 'react'
import {
  Box,
  Button,
  Circle,
  Field,
  Flex,
  Heading,
  HStack,
  Input,
  SimpleGrid,
  Spinner,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CloudOff,
  FileText,
  Images,
  LayoutList,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { MediaPickerField } from '@/components/media/MediaPickerField'
import { SignedImage } from '@/components/media/SignedImage'
import { EntityIcon } from '@/components/ui/EntityBits'
import {
  EmptyState,
  ErrorState,
  InlineError,
  LoadingState,
  PageHeader,
  Surface,
} from '@/components/ui/primitives'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/features/auth/AuthProvider'
import { useAchievement, useCategories, useTemplates } from '@/hooks/queries'
import { useLocalDraft } from '@/hooks/useLocalDraft'
import { useOnlineStatus } from '@/hooks/useUtility'
import { CATEGORY_METRIC_LABELS, QUANTITY_LABELS } from '@/lib/constants'
import { invalidateContent, qk } from '@/lib/queryKeys'
import { getErrorMessage, PartialSaveError } from '@/lib/supabase'
import { formatDate, formatTimestamp, todayIso } from '@/lib/utils'
import { saveAchievementWithMedia } from '@/services/achievements'
import type { Achievement, AchievementTemplate, Category, MediaAsset } from '@/types/domain'

const STEPS = [
  { label: 'Category', icon: LayoutList },
  { label: 'Details', icon: Sparkles },
  { label: 'Attachments', icon: Images },
  { label: 'Review', icon: Check },
] as const

const datePattern = /^\d{4}-\d{2}-\d{2}$/

const detailsSchema = z.object({
  title: z.string().trim().min(1, 'Give your achievement a title.').max(160, 'Keep the title under 160 characters.'),
  description: z
    .string()
    .trim()
    .max(5000, 'Keep the story under 5000 characters.'),
  achievedOn: z
    .string()
    .regex(datePattern, 'Choose the date it happened.')
    .refine((value) => value <= todayIso(), 'The date can’t be in the future.'),
  quantity: z
    .string()
    .trim()
    .refine((value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 100000, 'Enter a whole number from 1 to 100,000.'),
})

interface WizardState {
  categoryId: string
  templateId: string | null
  title: string
  description: string
  achievedOn: string
  quantity: string
  existing: MediaAsset[]
  coverMediaId: string | null
  step: number
}

interface DraftData {
  state: Omit<WizardState, 'newFiles'>
}

function initialState(): WizardState {
  return {
    categoryId: '',
    templateId: null,
    title: '',
    description: '',
    achievedOn: todayIso(),
    quantity: '1',
    existing: [],
    coverMediaId: null,
    step: 0,
  }
}

function stateFromAchievement(achievement: Achievement): WizardState {
  return {
    categoryId: achievement.categoryId,
    templateId: achievement.templateId,
    title: achievement.title,
    description: achievement.description,
    achievedOn: achievement.achievedOn,
    quantity: String(achievement.quantity),
    existing: achievement.media ?? [],
    coverMediaId: achievement.coverMediaId ?? null,
    step: 0,
  }
}

export function AchievementWizardPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()

  const categoriesQuery = useCategories()
  const templatesQuery = useTemplates()
  const achievementQuery = useAchievement(id)
  const categories = categoriesQuery.data ?? []
  const templates: AchievementTemplate[] = templatesQuery.data ?? []

  const [state, setState] = useState<WizardState>(initialState)
  const [newFiles, setNewFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [initialized, setInitialized] = useState(false)
  const [discarding, setDiscarding] = useState(false)

  // Hydrate the edit form once the achievement arrives.
  useEffect(() => {
    if (!isEdit || !achievementQuery.data || initialized) return
    setState(stateFromAchievement(achievementQuery.data))
    setInitialized(true)
  }, [isEdit, achievementQuery.data, initialized])

  const draftId = 'new'
  const hasContent = useMemo(
    () =>
      Boolean(
        state.categoryId ||
          state.title.trim() ||
          state.description.trim() ||
          state.existing.length > 0 ||
          newFiles.length > 0 ||
          state.step > 0,
      ),
    [state, newFiles.length],
  )

  const draftData = useMemo<DraftData>(
    () => ({
      state: {
        categoryId: state.categoryId,
        templateId: state.templateId,
        title: state.title,
        description: state.description,
        achievedOn: state.achievedOn,
        quantity: state.quantity,
        existing: state.existing,
        coverMediaId: state.coverMediaId,
        step: state.step,
      },
    }),
    [state],
  )

  const draft = useLocalDraft<DraftData>({
    userId: user?.id,
    kind: 'achievement',
    draftId,
    data: draftData,
    files: newFiles,
    dirty: hasContent,
    enabled: !isEdit,
  })

  const selectedCategory = categories.find((c) => c.id === state.categoryId) ?? null
  const categoryTemplates = templates.filter((t) => t.categoryId === state.categoryId)

  function patch(next: Partial<WizardState>) {
    setState((prev) => ({ ...prev, ...next }))
    setFormError(null)
  }

  function resumeDraft() {
    if (!draft.pending) return
    const data = draft.pending.data?.state
    if (data) {
      setState({ ...initialState(), ...data, step: Math.min(Math.max(data.step ?? 0, 0), STEPS.length - 1) })
    }
    setNewFiles(draft.pending.files ?? [])
    setErrors({})
    draft.acceptPending()
    toast.info('Draft restored', 'Pick up right where you left off.')
  }

  async function discardDraft() {
    setDiscarding(true)
    try {
      await draft.discardPending()
    } finally {
      setDiscarding(false)
    }
  }

  function chooseCategory(category: Category) {
    if (category.id === state.categoryId) return
    patch({
      categoryId: category.id,
      templateId: null,
      title: '',
      description: '',
      quantity: '1',
    })
    setErrors({})
  }

  function applyTemplate(template: AchievementTemplate) {
    patch({ templateId: template.id, title: template.title, description: template.description })
    setErrors({})
  }

  function validateStep(step: number): boolean {
    if (step === 0) {
      if (!state.categoryId) {
        setErrors({ categoryId: 'Choose a category to continue.' })
        return false
      }
      setErrors({})
      return true
    }
    if (step === 1) {
      const result = detailsSchema.safeParse({
        title: state.title,
        description: state.description,
        achievedOn: state.achievedOn,
        quantity: state.quantity,
      })
      if (!result.success) {
        const next: Record<string, string> = {}
        for (const issue of result.error.issues) {
          const key = String(issue.path[0] ?? 'form')
          if (!next[key]) next[key] = issue.message
        }
        setErrors(next)
        return false
      }
      setErrors({})
      return true
    }
    return true
  }

  function goNext() {
    if (!validateStep(state.step)) return
    patch({ step: Math.min(state.step + 1, STEPS.length - 1) })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function goBack() {
    setErrors({})
    patch({ step: Math.max(state.step - 1, 0) })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function goToStep(target: number) {
    if (target === state.step) return
    if (target < state.step) {
      setErrors({})
      patch({ step: target })
      return
    }
    // Validate each intermediate step before jumping forward.
    for (let s = state.step; s < target; s += 1) {
      if (!validateStep(s)) {
        if (state.step !== s) patch({ step: s })
        return
      }
    }
    patch({ step: target })
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('You need to be signed in.')
      if (!validateStep(0) || !validateStep(1)) {
        throw new Error('Please complete the required fields before saving.')
      }
      return saveAchievementWithMedia({
        userId: user.id,
        id: id ?? undefined,
        input: {
          categoryId: state.categoryId,
          templateId: state.templateId,
          title: state.title,
          description: state.description,
          achievedOn: state.achievedOn,
          quantity: Math.round(Number(state.quantity)),
          coverMediaId: null,
        },
        mediaIds: state.existing.map((m) => m.id),
        coverMediaId: state.coverMediaId,
        newFiles,
      })
    },
    onSuccess: async ({ id: savedId }) => {
      if (!isEdit) await draft.clearDraft()
      await Promise.all([
        invalidateContent(queryClient),
        queryClient.invalidateQueries({ queryKey: qk.achievement(savedId) }),
      ])
      toast.success(isEdit ? 'Achievement updated' : 'Achievement saved', isEdit ? undefined : 'A new chapter for your story.')
      navigate(`/achievements/${savedId}`, { replace: true })
    },
    onError: async (error) => {
      await invalidateContent(queryClient)
      if (error instanceof PartialSaveError) {
        if (!isEdit) await draft.clearDraft()
        toast.error('Achievement saved — attachments incomplete', error.message)
        navigate(`/achievements/${error.savedId}/edit`, { replace: true })
        return
      }
      setFormError(getErrorMessage(error))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
  })

  function handleSave() {
    // Make validation failures visible on the step that needs attention.
    if (!validateStep(0)) {
      patch({ step: 0 })
      return
    }
    if (!validateStep(1)) {
      patch({ step: 1 })
      return
    }
    setFormError(null)
    saveMutation.mutate()
  }

  // -------------------------------------------------------------------------
  // Edit-mode loading / error states
  // -------------------------------------------------------------------------
  if (isEdit) {
    if (achievementQuery.isLoading || !initialized) {
      return <LoadingState label="Opening your achievement…" />
    }
    if (achievementQuery.isError) {
      const notFound = (achievementQuery.error as { code?: string })?.code === 'NOT_FOUND'
      if (notFound) {
        return (
          <>
            <PageHeader eyebrow="Edit achievement" title="We couldn’t find that achievement" />
            <EmptyState
              icon={FileText}
              title="It may have been deleted"
              description="Head back to your achievements to see what’s still there."
              action={
                <Button asChild colorPalette="teal" size="sm">
                  <RouterLink to="/achievements">Back to achievements</RouterLink>
                </Button>
              }
            />
          </>
        )
      }
      return (
        <>
          <PageHeader eyebrow="Edit achievement" title="Edit achievement" />
          <ErrorState description={getErrorMessage(achievementQuery.error)} onRetry={() => void achievementQuery.refetch()} />
        </>
      )
    }
  }

  const categoriesLoading = categoriesQuery.isLoading || templatesQuery.isLoading
  const categoriesError = categoriesQuery.isError

  if (!isEdit && !draft.ready) {
    return <LoadingState label="Preparing your draft…" />
  }

  const totalFiles = state.existing.length + newFiles.length
  const imagesCount =
    state.existing.filter((m) => m.kind === 'image').length + newFiles.filter((f) => f.type.startsWith('image/')).length
  const docsCount = totalFiles - imagesCount

  return (
    <>
      <PageHeader
        eyebrow={isEdit ? 'Edit achievement' : 'New achievement'}
        title={isEdit ? 'Refine this achievement' : 'Record an achievement'}
        description={
          isEdit
            ? 'Update the details, swap photos, or move it to a different category.'
            : 'Four short steps. Your progress is kept as a local draft on this device, even offline.'
        }
        actions={
          <Button asChild variant="ghost" color="fg.muted">
            <RouterLink to={isEdit && id ? `/achievements/${id}` : '/achievements'}>
              <ArrowLeft size={16} /> Cancel
            </RouterLink>
          </Button>
        }
      />

      {!isEdit && draft.pending ? (
        <Surface mb="6" p="4" borderColor="orange.300" bg="bg.warning" _dark={{ borderColor: 'orange.700' }}>
          <Flex direction={{ base: 'column', sm: 'row' }} gap="3" align={{ base: 'stretch', sm: 'center' }} justify="space-between">
            <Box>
              <Text fontWeight="600" fontSize="sm" color="fg">
                You have an unfinished draft
              </Text>
              <Text fontSize="sm" color="fg.muted" mt="0.5">
                Saved locally {formatTimestamp(new Date(draft.pending.updatedAt).toISOString())}
                {draft.pending.data?.state?.title ? ` · “${draft.pending.data.state.title}”` : ''}
              </Text>
            </Box>
            <HStack gap="2" flexShrink={0}>
              <Button size="sm" colorPalette="teal" onClick={resumeDraft}>
                <RotateCcw size={14} /> Resume draft
              </Button>
              <Button size="sm" variant="outline" onClick={() => void discardDraft()} loading={discarding}>
                <Trash2 size={14} /> Discard
              </Button>
            </HStack>
          </Flex>
        </Surface>
      ) : null}

      {/* Step indicator */}
      <Box as="nav" aria-label="Achievement steps" mb="6">
        <Flex gap="1.5" wrap="wrap">
          {STEPS.map((step, index) => {
            const StepIcon = step.icon
            const isCurrent = index === state.step
            const isComplete = index < state.step
            return (
              <Box
                key={step.label}
                as="button"
                onClick={() => {
                  if (index <= state.step) goToStep(index)
                }}
                aria-disabled={index > state.step || undefined}
                aria-current={isCurrent ? 'step' : undefined}
                flex={{ base: '1 1 40%', sm: '1' }}
                minW="0"
                display="flex"
                alignItems="center"
                gap="2.5"
                px={{ base: '3', md: '4' }}
                py="2.5"
                borderRadius="xl"
                borderWidth="1px"
                borderColor={isCurrent ? 'teal.500' : isComplete ? 'teal.200' : 'border'}
                bg={isCurrent ? 'teal.subtle' : isComplete ? 'bg.panel' : 'bg.subtle'}
                _dark={{ borderColor: isCurrent ? 'teal.400' : isComplete ? 'teal.800' : 'border', bg: isCurrent ? 'teal.950' : isComplete ? 'bg.panel' : 'bg.subtle' }}
                opacity={index > state.step ? 0.6 : 1}
                cursor={index > state.step ? 'not-allowed' : 'pointer'}
                textAlign="left"
                transition="all 150ms ease"
              >
                <Circle
                  size="7"
                  flexShrink={0}
                  bg={isCurrent ? 'teal.600' : isComplete ? 'teal.subtle' : 'bg.muted'}
                  color={isCurrent ? 'white' : isComplete ? 'teal.fg' : 'fg.subtle'}
                  fontSize="xs"
                  fontWeight="700"
                >
                  {isComplete ? <Check size={14} /> : <StepIcon size={14} />}
                </Circle>
                <Box minW="0">
                  <Text fontSize="10px" fontWeight="600" letterSpacing="0.1em" textTransform="uppercase" color="fg.subtle" lineHeight="1.2">
                    Step {index + 1}
                  </Text>
                  <Text fontSize="sm" fontWeight={isCurrent ? '600' : '500'} color={isCurrent ? 'fg' : 'fg.muted'} lineClamp={1}>
                    {step.label}
                  </Text>
                </Box>
              </Box>
            )
          })}
        </Flex>
      </Box>

      {formError ? (
        <Box mb="5">
          <InlineError>{formError}</InlineError>
        </Box>
      ) : null}

      <Surface p={{ base: '5', md: '7' }}>
        {/* Step 1 — Category */}
        {state.step === 0 ? (
          <VStack align="stretch" gap="5">
            <Box>
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.6rem" letterSpacing="-0.015em" mb="1">
                What kind of win is this?
              </Heading>
              <Text color="fg.muted" fontSize="sm" lineHeight="1.6">
                Categories keep your achievements organised and power your badges. Choose the closest fit.
              </Text>
            </Box>

            {categoriesLoading ? (
              <Flex justify="center" py="10">
                <Spinner color="teal.500" />
              </Flex>
            ) : categoriesError ? (
              <ErrorState
                title="Categories could not be loaded"
                description={getErrorMessage(categoriesQuery.error)}
                onRetry={() => void categoriesQuery.refetch()}
              />
            ) : categories.length === 0 ? (
              <EmptyState
                icon={LayoutList}
                title="No categories available"
                description="Apply the database seed migration to load the default categories, or run the app setup again."
              />
            ) : (
              <>
                <SimpleGrid columns={{ base: 2, sm: 3, md: 4 }} gap="3" role="radiogroup" aria-label="Category">
                  {categories.map((category) => {
                    const selected = category.id === state.categoryId
                    return (
                      <Box
                        key={category.id}
                        as="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => chooseCategory(category)}
                        textAlign="left"
                        p="3.5"
                        borderRadius="xl"
                        borderWidth={selected ? '2px' : '1px'}
                        borderColor={selected ? 'teal.500' : 'border'}
                        bg={selected ? 'teal.subtle' : 'bg.subtle'}
                        _dark={{ bg: selected ? 'teal.950' : 'bg.subtle' }}
                        transition="border-color 120ms ease, background 120ms ease, transform 120ms ease"
                        _hover={{ borderColor: selected ? 'teal.500' : 'border.emphasized', transform: 'translateY(-1px)' }}
                        position="relative"
                        minH="92px"
                      >
                        <VStack align="flex-start" gap="2">
                          <EntityIcon icon={category.icon} color={category.color} />
                          <Text fontSize="sm" fontWeight="600" color="fg" lineHeight="1.25">
                            {category.name}
                          </Text>
                          {category.metricKey ? (
                            <Text fontSize="10.5px" color="fg.subtle" lineHeight="1.3">
                              {CATEGORY_METRIC_LABELS[category.metricKey]}
                            </Text>
                          ) : null}
                        </VStack>
                        {selected ? (
                          <Circle size="5" position="absolute" top="2.5" right="2.5" bg="teal.600" color="white">
                            <Check size={12} />
                          </Circle>
                        ) : null}
                      </Box>
                    )
                  })}
                </SimpleGrid>
                {errors.categoryId ? (
                  <Text fontSize="sm" color="fg.error" fontWeight="500">
                    {errors.categoryId}
                  </Text>
                ) : null}
                <Text fontSize="xs" color="fg.subtle">
                  Need a new category?{' '}
                  <RouterLink to="/profile?tab=categories" style={{ color: 'var(--chakra-colors-teal-600)', fontWeight: 600 }}>
                    Manage categories in Settings
                  </RouterLink>
                  .
                </Text>
              </>
            )}

            {selectedCategory && categoryTemplates.length > 0 ? (
              <Box borderTopWidth="1px" borderColor="border.muted" pt="5">
                <Text fontSize="sm" fontWeight="600" mb="0.5">
                  Start from a suggestion{' '}
                  <Text as="span" color="fg.subtle" fontWeight="400">
                    · optional
                  </Text>
                </Text>
                <Text fontSize="sm" color="fg.muted" mb="3">
                  We’ll prefill the title and description — you can edit everything afterward.
                </Text>
                <Flex gap="2" wrap="wrap">
                  {categoryTemplates.map((template) => {
                    const active = state.templateId === template.id
                    return (
                      <Button
                        key={template.id}
                        type="button"
                        size="sm"
                        variant={active ? 'solid' : 'outline'}
                        colorPalette={active ? 'teal' : 'gray'}
                        borderRadius="full"
                        onClick={() => applyTemplate(template)}
                      >
                        {template.title}
                      </Button>
                    )
                  })}
                </Flex>
              </Box>
            ) : null}
          </VStack>
        ) : null}

        {/* Step 2 — Details */}
        {state.step === 1 ? (
          <VStack align="stretch" gap="5">
            <Box>
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.6rem" letterSpacing="-0.015em" mb="1">
                Tell the story
              </Heading>
              <Text color="fg.muted" fontSize="sm" lineHeight="1.6">
                What happened, and why does it matter to you? Future-you will be glad you wrote it down.
              </Text>
            </Box>

            <Field.Root invalid={Boolean(errors.title)} required>
              <Field.Label htmlFor="achievement-title">Title</Field.Label>
              <Input
                id="achievement-title"
                placeholder="e.g. Finished my first 10K run"
                maxLength={160}
                value={state.title}
                onChange={(event) => patch({ title: event.target.value })}
                autoFocus
              />
              <Field.ErrorText>{errors.title}</Field.ErrorText>
            </Field.Root>

            <Field.Root invalid={Boolean(errors.description)}>
              <Field.Label htmlFor="achievement-description">
                Story{' '}
                <Text as="span" color="fg.subtle" fontWeight="400">
                  · optional
                </Text>
              </Field.Label>
              <Textarea
                id="achievement-description"
                rows={5}
                placeholder="What did it take? Who helped? How did it feel when you crossed the line?"
                maxLength={5000}
                value={state.description}
                onChange={(event) => patch({ description: event.target.value })}
              />
              <Field.HelperText>{state.description.length} / 5000 characters</Field.HelperText>
              <Field.ErrorText>{errors.description}</Field.ErrorText>
            </Field.Root>

            <Flex gap="4" direction={{ base: 'column', sm: 'row' }}>
              <Field.Root invalid={Boolean(errors.achievedOn)} required flex="1">
                <Field.Label htmlFor="achievement-date">When did it happen?</Field.Label>
                <Input
                  id="achievement-date"
                  type="date"
                  max={todayIso()}
                  value={state.achievedOn}
                  onChange={(event) => patch({ achievedOn: event.target.value })}
                />
                <Field.ErrorText>{errors.achievedOn}</Field.ErrorText>
              </Field.Root>

              <Field.Root invalid={Boolean(errors.quantity)} flex="1">
                <Field.Label htmlFor="achievement-quantity">
                  {selectedCategory?.metricKey
                    ? QUANTITY_LABELS[selectedCategory.metricKey].label
                    : 'How many should this count as?'}
                </Field.Label>
                <Input
                  id="achievement-quantity"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100000}
                  step={1}
                  value={state.quantity}
                  onChange={(event) => patch({ quantity: event.target.value })}
                />
                <Field.HelperText>
                  {selectedCategory?.metricKey
                    ? 'Used to calculate progress toward reading, fitness and other badges.'
                    : 'Usually 1. Raise it if this entry represents several wins at once.'}
                </Field.HelperText>
                <Field.ErrorText>{errors.quantity}</Field.ErrorText>
              </Field.Root>
            </Flex>
          </VStack>
        ) : null}

        {/* Step 3 — Attachments */}
        {state.step === 2 ? (
          <VStack align="stretch" gap="5">
            <Box>
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.6rem" letterSpacing="-0.015em" mb="1">
                Add proof of the moment
              </Heading>
              <Text color="fg.muted" fontSize="sm" lineHeight="1.6">
                A medal photo, a certificate, a screenshot of the finish line. Attachments are optional and stored privately.
              </Text>
            </Box>
            <MediaPickerField
              existing={state.existing}
              onExistingChange={(media) => patch({ existing: media })}
              newFiles={newFiles}
              onNewFilesChange={setNewFiles}
              coverMediaId={state.coverMediaId}
              onCoverChange={(cover) => patch({ coverMediaId: cover })}
              allowDocuments
              maxFiles={12}
              label="Photos & documents"
            />
          </VStack>
        ) : null}

        {/* Step 4 — Review */}
        {state.step === 3 ? (
          <VStack align="stretch" gap="5">
            <Box>
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.6rem" letterSpacing="-0.015em" mb="1">
                One last look
              </Heading>
              <Text color="fg.muted" fontSize="sm" lineHeight="1.6">
                Check everything reads the way you want it to. You can always edit later.
              </Text>
            </Box>

            <Surface bg="bg.subtle" boxShadow="none" overflow="hidden">
              <Box aspectRatio={{ base: '16 / 9', sm: '21 / 9' }} bg="bg.muted" position="relative" overflow="hidden">
                {(() => {
                  const coverExisting = state.existing.find((m) => m.id === state.coverMediaId && m.kind === 'image')
                  if (coverExisting) {
                    return <SignedImage path={coverExisting.storagePath} alt={state.title || 'Cover photo'} />
                  }
                  const newCoverFile = newFiles.find(
                    (file) => file.type.startsWith('image/') && (!state.coverMediaId || newFiles.length === 1),
                  )
                  if (newCoverFile && !coverExisting) {
                    return <NewFilePreview file={newCoverFile} alt={state.title || 'Cover photo'} />
                  }
                  return (
                    <Box
                      w="100%"
                      h="100%"
                      display="flex"
                      alignItems="center"
                      justifyContent="center"
                      bg="bg.muted"
                    >
                      {selectedCategory ? (
                        <EntityIcon icon={selectedCategory.icon} color={selectedCategory.color} size="lg" />
                      ) : (
                        <Sparkles size={26} color="var(--chakra-colors-fg-subtle)" />
                      )}
                    </Box>
                  )
                })()}
              </Box>
              <Box p={{ base: '4', md: '5' }}>
                <HStack gap="2" wrap="wrap" mb="2">
                  {selectedCategory ? (
                    <HStack gap="1.5" fontSize="xs" fontWeight="600" color="fg.muted">
                      <EntityIcon icon={selectedCategory.icon} color={selectedCategory.color} size="sm" />
                      {selectedCategory.name}
                    </HStack>
                  ) : null}
                  <Text fontSize="xs" color="fg.subtle">
                    ·
                  </Text>
                  <HStack gap="1.5" fontSize="xs" color="fg.subtle">
                    <CalendarClock size={13} /> {formatDate(state.achievedOn, 'MMMM d, yyyy')}
                  </HStack>
                </HStack>
                <Heading as="h3" fontFamily="heading" fontWeight="500" fontSize={{ base: '1.5rem', md: '1.9rem' }} lineHeight="1.2" letterSpacing="-0.015em" mb="2">
                  {state.title.trim() || 'Untitled achievement'}
                </Heading>
                <Text color="fg.muted" lineHeight="1.7" whiteSpace="pre-wrap" fontSize="sm">
                  {state.description.trim() || 'No story added yet.'}
                </Text>
                <HStack gap="2" mt="4" wrap="wrap">
                  <Box px="2.5" py="1" borderRadius="full" bg="bg.panel" borderWidth="1px" borderColor="border" fontSize="xs" color="fg.muted">
                    Counts as {Math.round(Number(state.quantity) || 1)}
                  </Box>
                  <Box px="2.5" py="1" borderRadius="full" bg="bg.panel" borderWidth="1px" borderColor="border" fontSize="xs" color="fg.muted">
                    {imagesCount} {imagesCount === 1 ? 'photo' : 'photos'}
                    {docsCount > 0 ? ` · ${docsCount} ${docsCount === 1 ? 'document' : 'documents'}` : ''}
                  </Box>
                  {selectedCategory?.metricKey ? (
                    <Box px="2.5" py="1" borderRadius="full" bg="teal.subtle" color="teal.fg" fontSize="xs" fontWeight="500">
                      Counts toward {CATEGORY_METRIC_LABELS[selectedCategory.metricKey].replace('counts toward ', '')}
                    </Box>
                  ) : null}
                </HStack>
              </Box>
            </Surface>

            {!online ? (
              <Box bg="bg.warning" borderWidth="1px" borderColor="border.warning" borderRadius="xl" px="4" py="3">
                <HStack gap="2.5" color="fg.warning" align="flex-start">
                  <CloudOff size={17} aria-hidden="true" style={{ marginTop: 2 }} />
                  <Text fontSize="sm" lineHeight="1.5">
                    You’re offline right now, so this can’t be saved to your account yet. Your draft stays safe on this
                    device — come back when you’re connected.
                  </Text>
                </HStack>
              </Box>
            ) : null}

            {!isEdit && draft.saveFailed ? (
              <Text fontSize="sm" color="fg.error">
                LifeLog couldn’t update the local draft (device storage may be full). Your changes are still here, but
                may not survive closing this tab.
              </Text>
            ) : null}

            {saveMutation.isError && !(saveMutation.error instanceof PartialSaveError) ? (
              <InlineError>{getErrorMessage(saveMutation.error)}</InlineError>
            ) : null}
          </VStack>
        ) : null}

        {/* Footer controls */}
        <Flex
          mt="7"
          pt="5"
          borderTopWidth="1px"
          borderColor="border.muted"
          justify="space-between"
          align="center"
          gap="3"
          direction={{ base: 'column-reverse', sm: 'row' }}
        >
          <Box>
            {state.step > 0 ? (
              <Button variant="ghost" onClick={goBack} disabled={saveMutation.isPending}>
                <ArrowLeft size={16} /> Back
              </Button>
            ) : (
              <Text fontSize="xs" color="fg.subtle" display={{ base: 'none', sm: 'block' }}>
                {!isEdit && draft.savedAt
                  ? `Draft saved on this device at ${new Date(draft.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : !isEdit
                    ? 'Drafts save automatically on this device.'
                    : ''}
              </Text>
            )}
          </Box>
          <HStack gap="2.5" w={{ base: '100%', sm: 'auto' }}>
            {state.step < STEPS.length - 1 ? (
              <Button colorPalette="teal" onClick={goNext} flex={{ base: '1', sm: 'initial' }}>
                Continue <ArrowRight size={16} />
              </Button>
            ) : (
              <Button
                colorPalette="teal"
                onClick={handleSave}
                loading={saveMutation.isPending}
                loadingText="Saving…"
                disabled={!online}
                flex={{ base: '1', sm: 'initial' }}
              >
                <Save size={16} /> {isEdit ? 'Save changes' : 'Save achievement'}
              </Button>
            )}
          </HStack>
        </Flex>
      </Surface>

    </>
  )
}

function NewFilePreview({ file, alt }: { file: File; alt: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])
  if (!url) return null
  return <img src={url} alt={alt} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
}
