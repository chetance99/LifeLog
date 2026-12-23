import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Field,
  Flex,
  HStack,
  Input,
  Spinner,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CloudOff, Flag, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { MediaPickerField } from '@/components/media/MediaPickerField'
import { AppDialog, InlineError, Surface } from '@/components/ui/primitives'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/features/auth/AuthProvider'
import { useTimelineEvent } from '@/hooks/queries'
import { useLocalDraft } from '@/hooks/useLocalDraft'
import { useOnlineStatus } from '@/hooks/useUtility'
import { invalidateContent } from '@/lib/queryKeys'
import { getErrorMessage, PartialSaveError } from '@/lib/supabase'
import { formatTimestamp, todayIso } from '@/lib/utils'
import { saveTimelineEventWithMedia } from '@/services/timeline'
import type { MediaAsset } from '@/types/domain'

const eventSchema = z.object({
  title: z.string().trim().min(1, 'Give this moment a title.').max(160, 'Keep the title under 160 characters.'),
  description: z.string().trim().max(5000, 'Keep the description under 5000 characters.'),
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.')
    .refine((value) => value <= todayIso(), 'A life event cannot be in the future.'),
  eventKind: z.enum(['life_event', 'milestone']),
})

type EventFormValues = z.infer<typeof eventSchema>

interface EventDraftData {
  title: string
  description: string
  eventDate: string
  eventKind: 'life_event' | 'milestone'
  existing: MediaAsset[]
  coverMediaId: string | null
}

export function TimelineEventDialog({
  open,
  onOpenChange,
  eventId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  eventId?: string | null
}) {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const isEdit = Boolean(eventId)
  const [existing, setExisting] = useState<MediaAsset[]>([])
  const [newFiles, setNewFiles] = useState<File[]>([])
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null)
  const [openSession, setOpenSession] = useState(0)
  const [discarding, setDiscarding] = useState(false)

  const eventQuery = useTimelineEvent(eventId ?? undefined, open && Boolean(eventId))
  const event = eventQuery.data

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      title: '',
      description: '',
      eventDate: todayIso(),
      eventKind: 'life_event',
    },
  })

  const eventKind = watch('eventKind')

  // On each open: a new event starts blank and re-checks local drafts; an
  // existing event hydrates once its record arrives.
  const wasOpenRef = useRef(false)
  const hydratedEventRef = useRef<string | null>(null)

  useEffect(() => {
    if (open && !wasOpenRef.current && !eventId) {
      setOpenSession((count) => count + 1)
      reset({ title: '', description: '', eventDate: todayIso(), eventKind: 'life_event' })
      setExisting([])
      setNewFiles([])
      setCoverMediaId(null)
    }
    if (!open) hydratedEventRef.current = null
    wasOpenRef.current = open
  }, [open, eventId, reset])

  useEffect(() => {
    if (!open || !eventId || !event) return
    if (hydratedEventRef.current === eventId) return
    hydratedEventRef.current = eventId
    reset({
      title: event.title,
      description: event.description,
      eventDate: event.eventDate,
      eventKind: event.eventKind,
    })
    setExisting(event.media ?? [])
    setNewFiles([])
    setCoverMediaId(event.coverMediaId ?? (event.media ?? []).find((m) => m.kind === 'image')?.id ?? null)
  }, [open, eventId, event, reset])

  const rawValues = watch()
  const draftJson = JSON.stringify({
    title: rawValues.title ?? '',
    description: rawValues.description ?? '',
    eventDate: rawValues.eventDate ?? '',
    eventKind: rawValues.eventKind ?? 'life_event',
    existing,
    coverMediaId,
  })
  const draftData = useMemo<EventDraftData>(() => JSON.parse(draftJson) as EventDraftData, [draftJson])
  const hasContent = useMemo(
    () =>
      Boolean(
        draftData.title.trim() ||
          draftData.description.trim() ||
          draftData.existing.length > 0 ||
          draftData.eventKind === 'milestone' ||
          draftData.coverMediaId,
      ) || newFiles.length > 0,
    [draftData, newFiles.length],
  )

  const draft = useLocalDraft<EventDraftData>({
    userId: user?.id,
    kind: 'event',
    draftId: 'new',
    data: draftData,
    files: newFiles,
    dirty: hasContent,
    enabled: !isEdit,
    reloadKey: openSession,
  })

  function resumeDraft() {
    if (!draft.pending) return
    const saved = draft.pending.data
    if (saved) {
      reset({
        title: saved.title ?? '',
        description: saved.description ?? '',
        eventDate: saved.eventDate ?? todayIso(),
        eventKind: saved.eventKind === 'milestone' ? 'milestone' : 'life_event',
      })
      setExisting(Array.isArray(saved.existing) ? saved.existing : [])
      setCoverMediaId(saved.coverMediaId ?? null)
    }
    setNewFiles(draft.pending.files ?? [])
    draft.acceptPending()
    toast.info('Draft restored', 'Your moment and its photos are back where you left them.')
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
    mutationFn: async (values: EventFormValues) => {
      if (!user) throw new Error('You need to be signed in.')
      return saveTimelineEventWithMedia({
        userId: user.id,
        id: eventId ?? undefined,
        values,
        mediaIds: existing.map((m) => m.id),
        coverMediaId,
        newFiles,
      })
    },
    onSuccess: async () => {
      if (!isEdit) await draft.clearDraft()
      await invalidateContent(queryClient)
      toast.success(isEdit ? 'Moment updated' : 'Moment added to your timeline')
      onOpenChange(false)
    },
    onError: async (error) => {
      await invalidateContent(queryClient)
      if (error instanceof PartialSaveError) {
        // The moment itself was saved; keep only the failure note for the user.
        if (!isEdit) await draft.clearDraft()
        toast.error('Moment saved — attachments incomplete', error.message)
        onOpenChange(false)
        navigate('/timeline')
        return
      }
      toast.error('Could not save this moment', getErrorMessage(error))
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
      title={isEdit ? 'Edit moment' : 'Add a life event'}
      description="Capture a memory, turning point or milestone that is not an achievement or journal entry."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Close
          </Button>
          <Button
            type="submit"
            form="timeline-event-form"
            colorPalette="teal"
            loading={mutation.isPending}
            loadingText="Saving…"
            disabled={!online || (isEdit && eventQuery.isLoading)}
          >
            {isEdit ? 'Save changes' : 'Add to timeline'}
          </Button>
        </>
      }
    >
      {isEdit && eventQuery.isLoading ? (
        <HStack justify="center" py="10">
          <Spinner color="teal.500" />
        </HStack>
      ) : isEdit && eventQuery.isError ? (
        <InlineError>{getErrorMessage(eventQuery.error)}</InlineError>
      ) : (
        <form id="timeline-event-form" onSubmit={onSubmit} noValidate>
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
                      You have an unfinished moment draft
                    </Text>
                    <Text fontSize="sm" color="fg.muted" mt="0.5">
                      Saved on this device {formatTimestamp(new Date(draft.pending!.updatedAt).toISOString())}
                      {draft.pending?.data?.title ? ` · “${draft.pending.data.title}”` : ''}
                      {draft.pending?.files?.length ? ` · ${draft.pending.files.length} photo${draft.pending.files.length === 1 ? '' : 's'}` : ''}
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

            {mutation.isError && !(mutation.error instanceof PartialSaveError) ? (
              <InlineError>{getErrorMessage(mutation.error)}</InlineError>
            ) : null}

            <Field.Root invalid={Boolean(errors.title)} required>
              <Field.Label htmlFor="event-title">Title</Field.Label>
              <Input id="event-title" placeholder="e.g. Moved to a new city" autoFocus {...register('title')} />
              <Field.ErrorText>{errors.title?.message}</Field.ErrorText>
            </Field.Root>

            <Field.Root>
              <Field.Label>What kind of moment is this?</Field.Label>
              <HStack gap="2" role="group" aria-label="Event kind">
                <Button
                  type="button"
                  size="sm"
                  variant={eventKind === 'life_event' ? 'solid' : 'outline'}
                  colorPalette={eventKind === 'life_event' ? 'teal' : 'gray'}
                  onClick={() => setValue('eventKind', 'life_event', { shouldDirty: true })}
                  aria-pressed={eventKind === 'life_event'}
                >
                  <Sparkles size={14} /> Life event
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={eventKind === 'milestone' ? 'solid' : 'outline'}
                  colorPalette={eventKind === 'milestone' ? 'teal' : 'gray'}
                  onClick={() => setValue('eventKind', 'milestone', { shouldDirty: true })}
                  aria-pressed={eventKind === 'milestone'}
                >
                  <Flag size={14} /> Milestone
                </Button>
              </HStack>
              <Text fontSize="xs" color="fg.muted" mt="1">
                Milestones are highlighted on your Home dashboard. Both appear on your timeline.
              </Text>
            </Field.Root>

            <Field.Root invalid={Boolean(errors.eventDate)} required>
              <Field.Label htmlFor="event-date">Date</Field.Label>
              <Input id="event-date" type="date" max={todayIso()} {...register('eventDate')} />
              <Field.ErrorText>{errors.eventDate?.message}</Field.ErrorText>
            </Field.Root>

            <Field.Root invalid={Boolean(errors.description)}>
              <Field.Label htmlFor="event-description">
                Story <Text as="span" color="fg.subtle" fontWeight="400">· optional</Text>
              </Field.Label>
              <Textarea
                id="event-description"
                rows={4}
                placeholder="Where were you? Who was there? What do you want to remember?"
                {...register('description')}
              />
              <Field.ErrorText>{errors.description?.message}</Field.ErrorText>
            </Field.Root>

            <MediaPickerField
              existing={existing}
              onExistingChange={setExisting}
              newFiles={newFiles}
              onNewFilesChange={setNewFiles}
              coverMediaId={coverMediaId}
              onCoverChange={setCoverMediaId}
              allowDocuments={false}
              maxFiles={8}
              label="Photographs · optional"
              hint="JPEG, PNG, WebP, GIF or AVIF up to 8 MB each. Photos upload when you save."
            />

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
                color="fg.warning"
                lineHeight="1.5"
                _dark={{ borderColor: 'orange.700' }}
              >
                <CloudOff size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
                <Text fontSize="sm" color="fg.warning">
                  {isEdit
                    ? 'You’re offline. Reconnect to save changes to this moment.'
                    : 'You’re offline. Keep writing — this moment and its photos are saved as a draft on this device until you reconnect.'}
                </Text>
              </Box>
            ) : null}

            {!isEdit && draft.savedAt && hasContent ? (
              <Text fontSize="xs" color="fg.subtle">
                Draft saved on this device at{' '}
                {new Date(draft.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
              </Text>
            ) : null}
          </VStack>
        </form>
      )}
    </AppDialog>
  )
}
