import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Flex,
  Field,
  HStack,
  IconButton,
  Input,
  NativeSelect,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CloudOff, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { AppDialog, InlineError, Surface } from '@/components/ui/primitives'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/features/auth/AuthProvider'
import { useCategories } from '@/hooks/queries'
import { useLocalDraft } from '@/hooks/useLocalDraft'
import { useOnlineStatus } from '@/hooks/useUtility'
import { invalidateContent, qk } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { formatTimestamp } from '@/lib/utils'
import { createGoal, updateGoal } from '@/services/goals'
import type { Goal } from '@/types/domain'

const optionalDate = z
  .string()
  .refine((value) => value === '' || /^\d{4}-\d{2}-\d{2}$/.test(value), 'Use a valid date.')

const goalSchema = z.object({
  title: z.string().trim().min(1, 'Give your goal a name.').max(160, 'Keep the title under 160 characters.'),
  description: z.string().trim().max(5000, 'Keep the description under 5000 characters.'),
  categoryId: z.string(),
  targetDate: optionalDate,
  milestones: z
    .array(
      z.object({
        title: z.string().trim().max(160, 'Keep milestones under 160 characters.'),
        dueDate: optionalDate,
      }),
    )
    .max(20, 'A goal can have up to 20 milestones.'),
})

type GoalFormValues = z.infer<typeof goalSchema>

interface GoalDraftData {
  title: string
  description: string
  categoryId: string
  targetDate: string
  milestones: Array<{ title: string; dueDate: string }>
}

const BLANK_GOAL: GoalFormValues = {
  title: '',
  description: '',
  categoryId: '',
  targetDate: '',
  milestones: [],
}

const NO_FILES: File[] = []

export function GoalFormDialog({
  open,
  onOpenChange,
  goal,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  goal?: Goal | null
}) {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: categories = [] } = useCategories()
  const isEdit = Boolean(goal)

  const [openSession, setOpenSession] = useState(0)
  const [discarding, setDiscarding] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    control,
    watch,
    formState: { errors },
  } = useForm<GoalFormValues>({
    resolver: zodResolver(goalSchema),
    defaultValues: BLANK_GOAL,
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'milestones' })

  // Each time the dialog opens, start from a clean form (or a resumed draft).
  // Only react to the open transition so a background refetch of `goal` never
  // wipes edits that are in progress.
  const wasOpenRef = useRef(false)
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setOpenSession((count) => count + 1)
      if (goal) {
        reset({
          title: goal.title,
          description: goal.description,
          categoryId: goal.categoryId ?? '',
          targetDate: goal.targetDate ?? '',
          milestones: [],
        })
      } else {
        reset(BLANK_GOAL)
      }
    }
    wasOpenRef.current = open
  }, [open, goal, reset])

  // Serialise the live form values so the draft object is referentially stable
  // unless something actually changed.
  const rawValues = watch()
  const draftJson = JSON.stringify({
    title: rawValues.title ?? '',
    description: rawValues.description ?? '',
    categoryId: rawValues.categoryId ?? '',
    targetDate: rawValues.targetDate ?? '',
    milestones: (rawValues.milestones ?? []).map((milestone) => ({
      title: milestone?.title ?? '',
      dueDate: milestone?.dueDate ?? '',
    })),
  })
  const draftData = useMemo<GoalDraftData>(() => JSON.parse(draftJson) as GoalDraftData, [draftJson])
  const hasContent = useMemo(
    () =>
      Boolean(
        draftData.title.trim() ||
          draftData.description.trim() ||
          draftData.categoryId ||
          draftData.targetDate ||
          draftData.milestones.some((milestone) => milestone.title.trim() || milestone.dueDate),
      ),
    [draftData],
  )

  const draft = useLocalDraft<GoalDraftData>({
    userId: user?.id,
    kind: 'goal',
    draftId: 'new',
    data: draftData,
    files: NO_FILES,
    dirty: hasContent,
    enabled: !isEdit,
    reloadKey: openSession,
  })

  function resumeDraft() {
    if (!draft.pending) return
    const saved = draft.pending.data
    reset({
      title: saved?.title ?? '',
      description: saved?.description ?? '',
      categoryId: saved?.categoryId ?? '',
      targetDate: saved?.targetDate ?? '',
      milestones: (saved?.milestones ?? [])
        .slice(0, 20)
        .map((milestone) => ({ title: milestone?.title ?? '', dueDate: milestone?.dueDate ?? '' })),
    })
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

  const mutation = useMutation({
    mutationFn: async (values: GoalFormValues) => {
      if (!user) throw new Error('You need to be signed in.')
      const payload = {
        title: values.title,
        description: values.description,
        categoryId: values.categoryId || null,
        targetDate: values.targetDate || null,
      }
      if (goal) {
        await updateGoal(goal.id, payload)
        return { id: goal.id, created: false }
      }
      const id = await createGoal(
        user.id,
        payload,
        values.milestones.filter((m) => m.title.trim().length > 0).map((m) => ({
          title: m.title,
          dueDate: m.dueDate || null,
        })),
      )
      return { id, created: true }
    },
    onSuccess: async ({ id, created }) => {
      if (created) await draft.clearDraft()
      await Promise.all([
        invalidateContent(queryClient),
        queryClient.invalidateQueries({ queryKey: qk.goals }),
        queryClient.invalidateQueries({ queryKey: qk.goal(id) }),
      ])
      toast.success(created ? 'Goal created' : 'Goal updated', created ? 'Take it one milestone at a time.' : undefined)
      onOpenChange(false)
      if (created) navigate(`/goals/${id}`)
    },
    onError: (error) => {
      toast.error('Could not save the goal', getErrorMessage(error))
    },
  })

  const onSubmit = handleSubmit((values) => mutation.mutate(values))
  const showDraft = !isEdit && Boolean(draft.pending)

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) onOpenChange(next)
      }}
      title={isEdit ? 'Edit goal' : 'Create a goal'}
      description={
        isEdit
          ? 'Update the details of this goal. Milestones are managed on its page.'
          : 'Describe what you want to achieve. You can add milestones now or later.'
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Close
          </Button>
          <Button
            type="submit"
            form="goal-form"
            colorPalette="teal"
            loading={mutation.isPending}
            loadingText="Saving…"
            disabled={!online}
          >
            {isEdit ? 'Save changes' : 'Create goal'}
          </Button>
        </>
      }
    >
      <form id="goal-form" onSubmit={onSubmit} noValidate>
        <VStack align="stretch" gap="4">
          {showDraft ? (
            <Surface p="3.5" borderColor="orange.300" bg="bg.warning" boxShadow="none" _dark={{ borderColor: 'orange.700' }}>
              <Flex
                direction={{ base: 'column', sm: 'row' }}
                gap="3"
                align={{ base: 'stretch', sm: 'center' }}
                justify="space-between"
              >
                <Box minW="0">
                  <Text fontWeight="600" fontSize="sm" color="fg">
                    You have an unfinished goal draft
                  </Text>
                  <Text fontSize="sm" color="fg.muted" mt="0.5">
                    Saved on this device {formatTimestamp(new Date(draft.pending!.updatedAt).toISOString())}
                    {draft.pending?.data?.title ? ` · “${draft.pending.data.title}”` : ''}
                  </Text>
                </Box>
                <HStack gap="2" flexShrink={0}>
                  <Button size="xs" colorPalette="teal" onClick={resumeDraft}>
                    <RotateCcw size={13} /> Resume draft
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => void discardDraft()} loading={discarding}>
                    <Trash2 size={13} /> Discard
                  </Button>
                </HStack>
              </Flex>
            </Surface>
          ) : null}

          {mutation.isError ? <InlineError>{getErrorMessage(mutation.error)}</InlineError> : null}

          <Field.Root invalid={Boolean(errors.title)} required>
            <Field.Label htmlFor="goal-title">Goal</Field.Label>
            <Input id="goal-title" placeholder="e.g. Run a half marathon" autoFocus {...register('title')} />
            <Field.ErrorText>{errors.title?.message}</Field.ErrorText>
          </Field.Root>

          <Field.Root invalid={Boolean(errors.description)}>
            <Field.Label htmlFor="goal-description">
              Why it matters <Text as="span" color="fg.subtle" fontWeight="400">· optional</Text>
            </Field.Label>
            <Textarea
              id="goal-description"
              rows={3}
              placeholder="What will reaching this goal change for you?"
              {...register('description')}
            />
            <Field.ErrorText>{errors.description?.message}</Field.ErrorText>
          </Field.Root>

          <Flex gap="4" direction={{ base: 'column', sm: 'row' }}>
            <Field.Root flex="1" invalid={Boolean(errors.categoryId)}>
              <Field.Label htmlFor="goal-category">Category · optional</Field.Label>
              <NativeSelect.Root>
                <NativeSelect.Field id="goal-category" {...register('categoryId')}>
                  <option value="">No category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
              <Field.ErrorText>{errors.categoryId?.message}</Field.ErrorText>
            </Field.Root>

            <Field.Root flex="1" invalid={Boolean(errors.targetDate)}>
              <Field.Label htmlFor="goal-target">Target date · optional</Field.Label>
              <Input id="goal-target" type="date" {...register('targetDate')} />
              <Field.ErrorText>{errors.targetDate?.message}</Field.ErrorText>
            </Field.Root>
          </Flex>

          {!isEdit ? (
            <VStack align="stretch" gap="2.5" pt="1">
              <Flex justify="space-between" align="center">
                <VStack align="flex-start" gap="0">
                  <Text fontSize="sm" fontWeight="600">
                    First steps <Text as="span" color="fg.subtle" fontWeight="400">· optional</Text>
                  </Text>
                  <Text fontSize="xs" color="fg.muted">
                    When a goal has milestones, its progress is calculated from them.
                  </Text>
                </VStack>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => append({ title: '', dueDate: '' })}
                  disabled={fields.length >= 20}
                >
                  <Plus size={14} /> Add milestone
                </Button>
              </Flex>

              {fields.length === 0 ? (
                <Text fontSize="sm" color="fg.subtle" bg="bg.subtle" borderRadius="lg" px="3" py="2.5">
                  No milestones yet. Without them you can move a progress slider manually.
                </Text>
              ) : (
                <VStack align="stretch" gap="2">
                  {fields.map((field, index) => (
                    <HStack key={field.id} align="flex-start" gap="2">
                      <Input
                        placeholder={`Milestone ${index + 1}`}
                        {...register(`milestones.${index}.title`)}
                        aria-label={`Milestone ${index + 1} title`}
                      />
                      <Input
                        type="date"
                        w={{ base: '150px', sm: '168px' }}
                        flexShrink={0}
                        {...register(`milestones.${index}.dueDate`)}
                        aria-label={`Milestone ${index + 1} due date`}
                      />
                      <IconButton
                        type="button"
                        variant="ghost"
                        color="fg.muted"
                        aria-label={`Remove milestone ${index + 1}`}
                        onClick={() => remove(index)}
                      >
                        <Trash2 size={16} />
                      </IconButton>
                    </HStack>
                  ))}
                </VStack>
              )}
              {errors.milestones?.message ? (
                <Text fontSize="xs" color="fg.error">
                  {errors.milestones.message}
                </Text>
              ) : null}
            </VStack>
          ) : null}

          {!online ? (
            <Box
              display="flex"
              alignItems="center"
              gap="2.5"
              bg="bg.warning"
              borderWidth="1px"
              borderColor="orange.300"
              borderRadius="lg"
              px="3.5"
              py="2.5"
              fontSize="sm"
              color="fg.warning"
              lineHeight="1.5"
              _dark={{ borderColor: 'orange.700' }}
            >
              <CloudOff size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
              <Text fontSize="sm" color="fg.warning">
                {isEdit
                  ? 'You’re offline. Reconnect to save changes to this goal.'
                  : 'You’re offline. Keep writing — this goal is saved as a draft on this device until you reconnect.'}
              </Text>
            </Box>
          ) : null}
        </VStack>
      </form>
    </AppDialog>
  )
}
