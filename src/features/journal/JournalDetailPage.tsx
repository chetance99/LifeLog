import { useState } from 'react'
import {
  AspectRatio,
  Box,
  Button,
  Circle,
  Flex,
  Heading,
  HStack,
  IconButton,
  SimpleGrid,
  Text,
  VStack,
} from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Download,
  Feather,
  Pencil,
  Pin,
  PinOff,
  Trash2,
  X,
} from 'lucide-react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import {
  AppDialog,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Pill,
  RouterBox,
  Surface,
} from '@/components/ui/primitives'
import { CategoryChip } from '@/components/ui/EntityBits'
import { SignedImage } from '@/components/media/SignedImage'
import { toast } from '@/components/ui/toaster'
import { useJournalEntry } from '@/hooks/queries'
import { useOnlineStatus } from '@/hooks/useUtility'
import { invalidateContent } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { createSignedUrl } from '@/services/profile'
import { deleteJournalEntry, setJournalPinned } from '@/services/journal'
import { formatDateLong, formatTimestamp } from '@/lib/utils'
import type { MediaAsset } from '@/types/domain'
import { RichTextContent } from './RichTextContent'

function readingTime(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 200))
}

export function JournalDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const query = useJournalEntry(id)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [lightbox, setLightbox] = useState<MediaAsset | null>(null)
  const [downloading, setDownloading] = useState(false)

  const pinMutation = useMutation({
    mutationFn: (pinned: boolean) => setJournalPinned(id!, pinned),
    onSuccess: async (_data, pinned) => {
      await invalidateContent(queryClient)
      toast.success(pinned ? 'Pinned to the top of your timeline' : 'Unpinned from your timeline')
    },
    onError: (error) => toast.error('Could not update pin', getErrorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteJournalEntry(id!),
    onSuccess: async () => {
      await invalidateContent(queryClient)
      toast.success('Journal entry deleted', 'Photos attached to it remain in your Memory Vault.')
      navigate('/journal', { replace: true })
    },
    onError: (error) => {
      setConfirmDelete(false)
      toast.error('Could not delete the entry', getErrorMessage(error))
    },
  })

  async function downloadPhoto(asset: MediaAsset) {
    setDownloading(true)
    try {
      const url = await createSignedUrl(asset.storagePath)
      if (!url) throw new Error('Could not create a download link.')
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      toast.error('Could not open the photo', getErrorMessage(error))
    } finally {
      setDownloading(false)
    }
  }

  if (query.isLoading) return <LoadingState label="Opening your entry…" />

  if (query.isError || !query.data) {
    const notFound = (query.error as { code?: string } | null)?.code === 'NOT_FOUND'
    return (
      <>
        <PageHeader eyebrow="Journal" title={notFound ? 'We couldn’t find that entry' : 'Journal entry'} />
        {notFound ? (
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
        ) : (
          <ErrorState description={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
        )}
      </>
    )
  }

  const entry = query.data
  const images = (entry.media ?? []).filter((m) => m.kind === 'image')
  const cover = images.find((m) => m.id === entry.coverMediaId) ?? images[0] ?? null
  const otherImages = images.filter((image) => image.id !== cover?.id)
  const linked = entry.linkedAchievements ?? []
  const tags = entry.tags ?? []

  return (
    <>
      <Box mb="5">
        <Button asChild variant="ghost" size="sm" color="fg.muted" ml="-2">
          <RouterLink to="/journal">
            <ArrowLeft size={16} /> All entries
          </RouterLink>
        </Button>
      </Box>

      <Box maxW="820px" mx="auto">
        <Surface overflow="hidden">
          <Box p={{ base: '5', md: '9' }} pb={{ base: '5', md: '7' }}>
            <Flex direction={{ base: 'column', sm: 'row' }} gap="4" justify="space-between" align={{ base: 'flex-start', sm: 'center' }} mb="5">
              <HStack gap="2.5" wrap="wrap" fontSize="sm" color="fg.muted">
                <HStack gap="1.5">
                  <CalendarDays size={15} aria-hidden="true" />
                  <Text as="span">{formatDateLong(entry.entryDate)}</Text>
                </HStack>
                <Text as="span" color="fg.subtle">
                  ·
                </Text>
                <Text as="span">{readingTime(entry.contentText)} min read</Text>
                {entry.isPinned ? (
                  <Pill bg="orange.subtle" color="orange.fg">
                    <Pin size={11} /> Pinned
                  </Pill>
                ) : null}
              </HStack>

              <HStack gap="1.5" flexShrink={0}>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => pinMutation.mutate(!entry.isPinned)}
                  loading={pinMutation.isPending}
                >
                  {entry.isPinned ? <PinOff size={13} /> : <Pin size={13} />}
                  {entry.isPinned ? 'Unpin' : 'Pin'}
                </Button>
                <Button asChild size="xs" variant="outline">
                  <RouterLink to={`/journal/${entry.id}/edit`}>
                    <Pencil size={13} /> Edit
                  </RouterLink>
                </Button>
                <IconButton
                  aria-label="Delete entry"
                  title="Delete entry"
                  size="xs"
                  variant="ghost"
                  color="fg.subtle"
                  _hover={{ color: 'fg.error', bg: 'bg.error' }}
                  onClick={() => setConfirmDelete(true)}
                  disabled={!online}
                >
                  <Trash2 size={15} />
                </IconButton>
              </HStack>
            </Flex>

            <Heading
              as="h1"
              fontFamily="heading"
              fontWeight="500"
              fontSize={{ base: '2.1rem', md: '3rem' }}
              lineHeight="1.08"
              letterSpacing="-0.025em"
              color="fg"
              mb={tags.length > 0 ? '4' : '0'}
            >
              {entry.title || 'Untitled entry'}
            </Heading>

            {tags.length > 0 ? (
              <HStack gap="2" wrap="wrap">
                {tags.map((tag) => (
                  <Pill key={tag} bg="bg.subtle" color="fg.muted">
                    #{tag}
                  </Pill>
                ))}
              </HStack>
            ) : null}
          </Box>

          {cover ? (
            <Box
              as="button"
              display="block"
              w="100%"
              cursor="zoom-in"
              onClick={() => setLightbox(cover)}
              aria-label={`View cover photo: ${cover.caption || cover.fileName}`}
            >
              <AspectRatio ratio={{ base: 4 / 3, md: 16 / 9 }}>
                <SignedImage path={cover.storagePath} alt={entry.title || 'Journal cover photo'} />
              </AspectRatio>
            </Box>
          ) : null}

          <Box px={{ base: '5', md: '9' }} py={{ base: '6', md: '8' }}>
            <RichTextContent doc={entry.contentJson} />

            {otherImages.length > 0 ? (
              <Box mt="9" pt="7" borderTopWidth="1px" borderColor="border.muted">
                <Text fontFamily="heading" fontSize="1.4rem" fontWeight="500" mb="3.5">
                  More from this day
                </Text>
                <SimpleGrid columns={{ base: 2, sm: 3 }} gap="3">
                  {otherImages.map((image) => (
                    <AspectRatio key={image.id} ratio={1}>
                      <Box
                        as="button"
                        borderRadius="xl"
                        overflow="hidden"
                        bg="bg.muted"
                        borderWidth="1px"
                        borderColor="border"
                        cursor="zoom-in"
                        onClick={() => setLightbox(image)}
                        aria-label={`View photo: ${image.caption || image.fileName}`}
                      >
                        <SignedImage path={image.storagePath} alt={image.caption || image.fileName} />
                      </Box>
                    </AspectRatio>
                  ))}
                </SimpleGrid>
              </Box>
            ) : null}

            {linked.length > 0 ? (
              <Box mt="9" pt="7" borderTopWidth="1px" borderColor="border.muted">
                <Text fontFamily="heading" fontSize="1.4rem" fontWeight="500" mb="1">
                  Achievements in this story
                </Text>
                <Text fontSize="sm" color="fg.muted" mb="4">
                  The wins connected to this entry.
                </Text>
                <VStack align="stretch" gap="2.5">
                  {linked.map((achievement) => (
                    <RouterBox
                      key={achievement.id}
                      to={`/achievements/${achievement.id}`}
                      display="flex"
                      alignItems="center"
                      gap="3.5"
                      p="3.5"
                      borderRadius="xl"
                      borderWidth="1px"
                      borderColor="border"
                      _hover={{ borderColor: 'teal.300', bg: 'bg.subtle' }}
                      css={{ textDecoration: 'none' }}
                    >
                      <Circle size="9" bg="teal.subtle" color="teal.fg" flexShrink={0}>
                        <BookOpen size={16} aria-hidden="true" />
                      </Circle>
                      <Box flex="1" minW="0">
                        <Text fontSize="sm" fontWeight="600" color="fg" truncate>
                          {achievement.title}
                        </Text>
                        <Text fontSize="xs" color="fg.subtle" mt="0.5">
                          {formatDateLong(achievement.achievedOn)}
                        </Text>
                      </Box>
                      {achievement.category ? <CategoryChip category={achievement.category} /> : null}
                    </RouterBox>
                  ))}
                </VStack>
              </Box>
            ) : null}

            <Flex
              mt="9"
              pt="5"
              borderTopWidth="1px"
              borderColor="border.muted"
              justify="space-between"
              align="center"
              gap="3"
              wrap="wrap"
            >
              <Text fontSize="xs" color="fg.subtle">
                Written {formatTimestamp(entry.createdAt)}
                {entry.updatedAt !== entry.createdAt ? ` · Updated ${formatTimestamp(entry.updatedAt)}` : ''}
              </Text>
              <HStack gap="2">
                <Button asChild size="sm" variant="outline">
                  <RouterLink to="/journal/new">
                    <Feather size={14} /> Write another
                  </RouterLink>
                </Button>
                <Button asChild size="sm" colorPalette="teal">
                  <RouterLink to={`/journal/${entry.id}/edit`}>
                    <Pencil size={14} /> Edit entry
                  </RouterLink>
                </Button>
              </HStack>
            </Flex>
          </Box>
        </Surface>
      </Box>

      <AppDialog
        open={Boolean(lightbox)}
        onOpenChange={(open) => !open && setLightbox(null)}
        title={lightbox?.caption || lightbox?.fileName || 'Photo'}
        size="xl"
        footer={
          lightbox ? (
            <>
              <Button variant="ghost" onClick={() => setLightbox(null)}>
                <X size={15} /> Close
              </Button>
              <Button variant="outline" onClick={() => void downloadPhoto(lightbox)} loading={downloading}>
                <Download size={15} /> Download
              </Button>
            </>
          ) : null
        }
      >
        {lightbox ? (
          <Box borderRadius="xl" overflow="hidden" bg="bg.subtle">
            <AspectRatio ratio={{ base: 4 / 3, md: 16 / 10 }}>
              <SignedImage path={lightbox.storagePath} alt={lightbox.caption || lightbox.fileName} fit="contain" />
            </AspectRatio>
          </Box>
        ) : null}
      </AppDialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this journal entry?"
        description={`“${entry.title || 'Untitled entry'}” will be permanently removed from your journal, timeline and insights. Attached photos stay in your Memory Vault. This can’t be undone.`}
        confirmLabel="Delete entry"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </>
  )
}
