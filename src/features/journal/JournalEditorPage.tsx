import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Circle,
  Field,
  Flex,
  HStack,
  IconButton,
  Input,
  InputGroup,
  Spinner,
  Switch,
  Text,
  VStack,
} from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Check,
  CloudOff,
  Feather,
  Link2,
  Pin,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react'
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MediaPickerField } from '@/components/media/MediaPickerField'
import {
  AppDialog,
  EmptyState,
  ErrorState,
  InlineError,
  LoadingState,
  PageHeader,
  Pill,
  Surface,
} from '@/components/ui/primitives'
import { CategoryChip } from '@/components/ui/EntityBits'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/features/auth/AuthProvider'
import { useAchievements, useJournalEntry, useUserTags } from '@/hooks/queries'
import { useLocalDraft } from '@/hooks/useLocalDraft'
import { useOnlineStatus } from '@/hooks/useUtility'
import { MAX_TAGS, MAX_TAG_LENGTH } from '@/lib/constants'
import { invalidateContent, qk } from '@/lib/queryKeys'
import { getErrorMessage, PartialSaveError } from '@/lib/supabase'
import { formatDateLong, formatTimestamp, todayIso } from '@/lib/utils'
import { saveJournalWithMedia, setJournalPinned } from '@/services/journal'
import type { Achievement, JournalEntry, MediaAsset } from '@/types/domain'
import { RichTextEditor } from './RichTextEditor'
import { TagInput } from './TagInput'

const EMPTY_DOC: Record<string, unknown> = { type: 'doc', content: [{ type: 'paragraph' }] }

interface JournalFormState {
  title: string
  contentJson: Record<string, unknown>
  contentText: string
  entryDate: string
  tags: string[]
  achievementIds: string[]
  pinned: boolean
  existing: MediaAsset[]
  coverMediaId: string | null
}

interface JournalDraftData {
  state: JournalFormState
}

function blankState(): JournalFormState {
  return {
    title: '',
    contentJson: EMPTY_DOC,
    contentText: '',
    entryDate: todayIso(),
    tags: [],
    achievementIds: [],
    pinned: false,
    existing: [],
    coverMediaId: null,
  }
}

function stateFromEntry(entry: JournalEntry): JournalFormState {
  return {
    title: entry.title,
    contentJson: entry.contentJson ?? EMPTY_DOC,
    contentText: entry.contentText,
    entryDate: entry.entryDate,
    tags: entry.tags ?? [],
    achievementIds: (entry.linkedAchievements ?? []).map((a) => a.id),
    pinned: entry.isPinned,
    existing: entry.media ?? [],
    coverMediaId: entry.coverMediaId,
  }
}

export function JournalEditorPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const prefillAchievement = searchParams.get('achievement')
  const isEdit = Boolean(id)
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()

  const entryQuery = useJournalEntry(id)
  const achievementsQuery = useAchievements()
  const tagsQuery = useUserTags()
  const achievements = achievementsQuery.data ?? []

  const [state, setState] = useState<JournalFormState>(blankState)
  const [newFiles, setNewFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [initialized, setInitialized] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const prefilledRef = useRef(false)

  // Hydrate from the saved entry when editing.
  useEffect(() => {
    if (!isEdit || !entryQuery.data || initialized) return
    setState(stateFromEntry(entryQuery.data))
    setInitialized(true)
  }, [isEdit, entryQuery.data, initialized])

  // Prefill a linked achievement when arriving from an achievement page.
  useEffect(() => {
    if (isEdit || prefilledRef.current || !prefillAchievement) return
    prefilledRef.current = true
    setState((prev) => ({
      ...prev,
      achievementIds: prev.achievementIds.includes(prefillAchievement)
        ? prev.achievementIds
        : [...prev.achievementIds, prefillAchievement],
    }))
  }, [isEdit, prefillAchievement])

  function patch(next: Partial<JournalFormState>) {
    setState((prev) => ({ ...prev, ...next }))
    setFormError(null)
  }

  const hasContent = useMemo(
    () =>
      Boolean(
        state.title.trim() ||
          state.contentText.trim() ||
          state.tags.length > 0 ||
          state.achievementIds.length > 0 ||
          state.existing.length > 0 ||
          state.pinned ||
          newFiles.length > 0,
      ),
    [state, newFiles.length],
  )

  const draftData = useMemo<JournalDraftData>(() => ({ state }), [state])

  const draft = useLocalDraft<JournalDraftData>({
    userId: user?.id,
    kind: 'journal',
    draftId: 'new',
    data: draftData,
    files: newFiles,
    dirty: hasContent,
    enabled: !isEdit,
  })

  function resumeDraft() {
    if (!draft.pending) return
    const restored = draft.pending.data?.state
    if (restored) {
      setState({
        ...blankState(),
        ...restored,
        contentJson: restored.contentJson ?? EMPTY_DOC,
        tags: (restored.tags ?? []).slice(0, MAX_TAGS),
      })
    }
    setNewFiles(draft.pending.files ?? [])
    setErrors({})
    draft.acceptPending()
    toast.info('Draft restored', 'Your words and photos are back where you left them.')
  }

  async function discardDraft() {
    setDiscarding(true)
    try {
      await draft.discardPending()
    } finally {
      setDiscarding(false)
    }
  }

  function validate(): boolean {
    const next: Record<string, string> = {}
    const title = state.title.trim()
    if (!title) next.title = 'Give this entry a title.'
    else if (title.length > 160) next.title = 'Keep the title under 160 characters.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(state.entryDate)) next.entryDate = 'Choose a date for this entry.'
    else if (state.entryDate > todayIso()) next.entryDate = 'A journal entry can’t be dated in the future.'
    if (!state.contentText.trim()) next.content = 'Write a few words before saving your entry.'
    if (state.tags.length > MAX_TAGS || state.tags.some((tag) => tag.length > MAX_TAG_LENGTH)) {
      next.tags = 'Check your tags — there may be too many or one that’s too long.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('You need to be signed in.')
      return saveJournalWithMedia({
        userId: user.id,
        id: id ?? undefined,
        values: {
          title: state.title,
          contentJson: state.contentJson,
          contentText: state.contentText,
          entryDate: state.entryDate,
          tags: state.tags,
          achievementIds: state.achievementIds,
        },
        mediaIds: state.existing.map((m) => m.id),
        coverMediaId: state.coverMediaId,
        newFiles,
      })
    },
    onSuccess: async ({ id: savedId }) => {
      // Pin state is saved separately so it also works for brand-new entries.
      const previousPinned = entryQuery.data?.isPinned ?? false
      let pinError: unknown = null
      if (state.pinned !== previousPinned) {
        try {
          await setJournalPinned(savedId, state.pinned)
        } catch (error) {
          pinError = error
        }
      }
      if (!isEdit) await draft.clearDraft()
      await Promise.all([
        invalidateContent(queryClient),
        queryClient.invalidateQueries({ queryKey: qk.journalEntry(savedId) }),
      ])
      if (pinError) {
        toast.error('Entry saved, but pin state could not be updated', getErrorMessage(pinError))
      } else {
        toast.success(isEdit ? 'Journal entry updated' : 'Journal entry saved', isEdit ? undefined : 'Thanks for taking the time to reflect.')
      }
      navigate(`/journal/${savedId}`, { replace: true })
    },
    onError: async (error) => {
      await invalidateContent(queryClient)
      if (error instanceof PartialSaveError) {
        if (!isEdit) await draft.clearDraft()
        toast.error('Entry saved — photos incomplete', error.message)
        navigate(`/journal/${error.savedId}/edit`, { replace: true })
        return
      }
      setFormError(getErrorMessage(error))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
  })

  function handleSave() {
    if (!validate()) {
      setFormError('Please fix the highlighted fields below.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setFormError(null)
    saveMutation.mutate()
  }

  if (isEdit) {
    if (entryQuery.isLoading || !initialized) return <LoadingState label="Opening your journal entry…" />
    if (entryQuery.isError) {
      const notFound = (entryQuery.error as { code?: string })?.code === 'NOT_FOUND'
      if (notFound) {
        return (
          <>
            <PageHeader eyebrow="Edit entry" title="We couldn’t find that entry" />
            <EmptyState
              icon={Feather}
              title="It may have been deleted"
              description="Head back to your journal to see what’s still there."
              action={
                <Button asChild colorPalette="teal" size="sm">
                  <RouterLink to="/journal">Back to journal</RouterLink>
                </Button>
              }
            />
          </>
        )
      }
      return (
        <>
          <PageHeader eyebrow="Edit entry" title="Edit entry" />
          <ErrorState description={getErrorMessage(entryQuery.error)} onRetry={() => void entryQuery.refetch()} />
        </>
      )
    }
  } else if (!draft.ready) {
    return <LoadingState label="Preparing your draft…" />
  }

  const achievementMap = new Map(achievements.map((a) => [a.id, a]))

  return (
    <>
      <Box mb="4">
        <Button asChild variant="ghost" size="sm" color="fg.muted" ml="-2">
          <RouterLink to={isEdit && id ? `/journal/${id}` : '/journal'}>
            <ArrowLeft size={16} /> {isEdit ? 'Back to entry' : 'All entries'}
          </RouterLink>
        </Button>
      </Box>

      <PageHeader
        eyebrow={isEdit ? 'Edit journal entry' : 'New journal entry'}
        title={isEdit ? 'Refine this entry' : 'Put the day into words'}
        description={
          isEdit
            ? 'Make any changes you like, then save when you’re happy.'
            : 'No pressure for it to be profound. A few honest lines, a photo, a small win — it all belongs.'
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

      {formError ? (
        <Box mb="5">
          <InlineError>{formError}</InlineError>
        </Box>
      ) : null}

      <Box display="grid" gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 320px' }} gap={{ base: '6', lg: '7' }} alignItems="start">
        {/* Writing column */}
        <VStack align="stretch" gap="5" minW="0">
          <Surface p={{ base: '4', md: '6' }}>
            <Field.Root invalid={Boolean(errors.title)} required>
              <Field.Label htmlFor="journal-title" srOnly>
                Title
              </Field.Label>
              <Input
                id="journal-title"
                variant="flushed"
                placeholder="Entry title…"
                value={state.title}
                onChange={(event) => patch({ title: event.target.value })}
                maxLength={160}
                fontFamily="heading"
                fontSize={{ base: '1.7rem', md: '2.1rem' }}
                fontWeight="500"
                lineHeight="1.2"
                letterSpacing="-0.015em"
                px="0"
                h="auto"
                py="1"
                borderColor="border"
                _focusVisible={{ borderColor: 'teal.500', boxShadow: 'none' }}
                autoComplete="off"
              />
              {errors.title ? (
                <Field.ErrorText>{errors.title}</Field.ErrorText>
              ) : (
                <Text fontSize="xs" color="fg.subtle" mt="1.5">
                  {formatDateLong(state.entryDate)}
                </Text>
              )}
            </Field.Root>

            <Box mt="5">
              <Field.Root invalid={Boolean(errors.content)}>
                <Field.Label htmlFor="journal-content" srOnly>
                  Entry
                </Field.Label>
                <RichTextEditor
                  value={state.contentJson}
                  onChange={(json, text) => patch({ contentJson: json, contentText: text })}
                  placeholder="What’s on your mind today?"
                  ariaLabel="Journal entry content"
                />
                {errors.content ? (
                  <Field.ErrorText mt="1.5">{errors.content}</Field.ErrorText>
                ) : null}
              </Field.Root>
              <Text id="journal-content" srOnly>
                Rich text editor
              </Text>
            </Box>
          </Surface>

          <Surface p={{ base: '4', md: '5' }}>
            <Text fontSize="sm" fontWeight="600" mb="2">
              Tags
            </Text>
            <TagInput
              tags={state.tags}
              onChange={(tags) => patch({ tags })}
              suggestions={tagsQuery.data ?? []}
              id="journal-tags"
            />
            {errors.tags ? (
              <Text fontSize="xs" color="fg.error" mt="1.5">
                {errors.tags}
              </Text>
            ) : null}
          </Surface>
        </VStack>

        {/* Side column */}
        <VStack align="stretch" gap="5" minW="0">
          <Surface p="4">
            <Text fontSize="sm" fontWeight="600" mb="3">
              Entry details
            </Text>
            <VStack align="stretch" gap="4">
              <Field.Root invalid={Boolean(errors.entryDate)}>
                <Field.Label htmlFor="journal-date">Date</Field.Label>
                <Input
                  id="journal-date"
                  type="date"
                  max={todayIso()}
                  value={state.entryDate}
                  onChange={(event) => patch({ entryDate: event.target.value })}
                />
                <Field.ErrorText>{errors.entryDate}</Field.ErrorText>
              </Field.Root>

              <Box borderTopWidth="1px" borderColor="border.muted" pt="4">
                <Switch.Root
                  checked={state.pinned}
                  onCheckedChange={(details) => patch({ pinned: details.checked })}
                  colorPalette="teal"
                >
                  <Switch.HiddenInput />
                  <Switch.Control>
                    <Switch.Thumb />
                  </Switch.Control>
                  <Switch.Label fontSize="sm" fontWeight="500" display="flex" alignItems="center" gap="1.5">
                    <Pin size={13} /> Pin this entry
                  </Switch.Label>
                </Switch.Root>
                <Text fontSize="xs" color="fg.subtle" mt="1.5">
                  Pinned entries are highlighted at the top of your timeline and journal.
                </Text>
              </Box>
            </VStack>
          </Surface>

          <Surface p="4">
            <Flex justify="space-between" align="center" gap="2" mb="3">
              <Text fontSize="sm" fontWeight="600">Linked achievements</Text>
              <Button size="xs" variant="outline" onClick={() => setPickerOpen(true)}>
                <Link2 size={13} /> Link
              </Button>
            </Flex>
            {state.achievementIds.length === 0 ? (
              <Text fontSize="sm" color="fg.subtle" lineHeight="1.6">
                Connect this entry to a win it relates to — like the story behind an achievement.
              </Text>
            ) : (
              <VStack align="stretch" gap="2">
                {state.achievementIds.map((achievementId) => {
                  const achievement = achievementMap.get(achievementId)
                  return (
                    <HStack
                      key={achievementId}
                      gap="2.5"
                      px="2.5"
                      py="2"
                      borderRadius="lg"
                      bg="bg.subtle"
                      borderWidth="1px"
                      borderColor="border.muted"
                    >
                      <Trophy size={14} color="var(--chakra-colors-teal-600)" aria-hidden="true" style={{ flexShrink: 0 }} />
                      <Text fontSize="sm" fontWeight="500" flex="1" minW="0" truncate color="fg">
                        {achievement?.title ?? (achievementId === prefillAchievement ? 'Linked achievement' : 'Achievement')}
                      </Text>
                      <IconButton
                        aria-label={`Remove link to ${achievement?.title ?? 'achievement'}`}
                        size="2xs"
                        variant="ghost"
                        color="fg.subtle"
                        onClick={() =>
                          patch({ achievementIds: state.achievementIds.filter((item) => item !== achievementId) })
                        }
                      >
                        <X size={13} />
                      </IconButton>
                    </HStack>
                  )
                })}
              </VStack>
            )}
          </Surface>

          <Surface p="4">
            <MediaPickerField
              existing={state.existing}
              onExistingChange={(media) => patch({ existing: media })}
              newFiles={newFiles}
              onNewFilesChange={setNewFiles}
              coverMediaId={state.coverMediaId}
              onCoverChange={(cover) => patch({ coverMediaId: cover })}
              allowDocuments={false}
              maxFiles={12}
              label="Photos"
              hint="JPEG, PNG, WebP, GIF or AVIF up to 8 MB each."
            />
          </Surface>

          <Surface p="4">
            {!online ? (
              <HStack gap="2" color="fg.warning" align="flex-start" mb="3">
                <CloudOff size={16} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0 }} />
                <Text fontSize="xs" lineHeight="1.5">
                  You’re offline. This entry can’t be saved to your account until you reconnect — your draft is safe on
                  this device.
                </Text>
              </HStack>
            ) : null}
            <Button
              colorPalette="teal"
              w="100%"
              size="lg"
              onClick={handleSave}
              loading={saveMutation.isPending}
              loadingText="Saving…"
              disabled={!online}
            >
              <Save size={17} /> {isEdit ? 'Save changes' : 'Save entry'}
            </Button>
            <Button asChild variant="ghost" w="100%" mt="2" color="fg.muted">
              <RouterLink to={isEdit && id ? `/journal/${id}` : '/journal'}>Cancel</RouterLink>
            </Button>
            <Box mt="3" pt="3" borderTopWidth="1px" borderColor="border.muted" minH="20px">
              {!isEdit ? (
                draft.saveFailed ? (
                  <Text fontSize="xs" color="fg.error" lineHeight="1.5">
                    Couldn’t update the local draft (device storage may be full). Your words are still here.
                  </Text>
                ) : draft.savedAt && hasContent ? (
                  <Text fontSize="xs" color="fg.success" lineHeight="1.5">
                    Draft saved on this device at{' '}
                    {new Date(draft.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. You can
                    safely close this tab.
                  </Text>
                ) : (
                  <Text fontSize="xs" color="fg.subtle" lineHeight="1.5">
                    Drafts save automatically on this device, even offline.
                  </Text>
                )
              ) : (
                <Text fontSize="xs" color="fg.subtle" lineHeight="1.5">
                  Last updated {formatTimestamp(entryQuery.data?.updatedAt)}
                </Text>
              )}
            </Box>
          </Surface>
        </VStack>
      </Box>

      <AchievementLinkDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        achievements={achievements}
        loading={achievementsQuery.isLoading}
        selectedIds={state.achievementIds}
        onApply={(ids) => {
          patch({ achievementIds: ids })
          setPickerOpen(false)
        }}
      />
    </>
  )
}

function AchievementLinkDialog({
  open,
  onOpenChange,
  achievements,
  loading,
  selectedIds,
  onApply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  achievements: Achievement[]
  loading: boolean
  selectedIds: string[]
  onApply: (ids: string[]) => void
}) {
  const [selected, setSelected] = useState<string[]>(selectedIds)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!open) return
    setSelected(selectedIds)
    setSearch('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const term = search.trim().toLowerCase()
  const visible = achievements.filter((achievement) => {
    if (!term) return true
    return (
      achievement.title.toLowerCase().includes(term) ||
      (achievement.category?.name.toLowerCase().includes(term) ?? false)
    )
  })

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Link achievements"
      description="Choose the wins this entry tells the story behind."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button colorPalette="teal" onClick={() => onApply(selected)}>
            Link {selected.length > 0 ? `${selected.length} ` : ''}selected
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="3">
        <InputGroup startElement={<Search size={16} color="var(--chakra-colors-fg-subtle)" />}>
          <Input
            placeholder="Search achievements…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search achievements to link"
            autoFocus
          />
        </InputGroup>
        {loading ? (
          <Flex justify="center" py="10">
            <Spinner color="teal.500" />
          </Flex>
        ) : achievements.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No achievements yet"
            description="Record an achievement first, then come back to link it to a journal entry."
            compact
          />
        ) : visible.length === 0 ? (
          <Text fontSize="sm" color="fg.muted" py="6" textAlign="center">
            No achievements match “{search.trim()}”.
          </Text>
        ) : (
          <VStack align="stretch" gap="2" maxH="46vh" overflowY="auto" pr="1">
            {visible.map((achievement) => {
              const isSelected = selected.includes(achievement.id)
              return (
                <Box
                  key={achievement.id}
                  as="button"
                  onClick={() =>
                    setSelected((prev) =>
                      prev.includes(achievement.id)
                        ? prev.filter((item) => item !== achievement.id)
                        : [...prev, achievement.id],
                    )
                  }
                  display="flex"
                  alignItems="center"
                  gap="3"
                  textAlign="left"
                  px="3.5"
                  py="3"
                  borderRadius="xl"
                  borderWidth={isSelected ? '2px' : '1px'}
                  borderColor={isSelected ? 'teal.500' : 'border'}
                  bg={isSelected ? 'teal.subtle' : 'bg.panel'}
                  _dark={{ bg: isSelected ? 'teal.950' : 'bg.panel' }}
                  aria-pressed={isSelected}
                >
                  <Circle
                    size="6"
                    flexShrink={0}
                    bg={isSelected ? 'teal.600' : 'bg.muted'}
                    color={isSelected ? 'white' : 'transparent'}
                  >
                    <Check size={13} strokeWidth={3} />
                  </Circle>
                  <Box flex="1" minW="0">
                    <Text fontSize="sm" fontWeight="600" color="fg" truncate>
                      {achievement.title}
                    </Text>
                    <HStack gap="2" mt="0.5">
                      <Text fontSize="xs" color="fg.subtle">
                        {formatDateLong(achievement.achievedOn)}
                      </Text>
                      {achievement.category ? <CategoryChip category={achievement.category} /> : null}
                    </HStack>
                  </Box>
                </Box>
              )
            })}
          </VStack>
        )}
        {selected.length > 0 ? (
          <Pill bg="teal.subtle" color="teal.fg" alignSelf="flex-start">
            <Link2 size={12} /> {selected.length} linked
          </Pill>
        ) : null}
      </VStack>
    </AppDialog>
  )
}
