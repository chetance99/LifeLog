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
  CalendarDays,
  Download,
  FileText,
  Feather,
  Pin,
  PinOff,
  Pencil,
  Trash2,
  Trophy,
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
import { CategoryChip, hexAlpha } from '@/components/ui/EntityBits'
import { SignedImage } from '@/components/media/SignedImage'
import { toast } from '@/components/ui/toaster'
import { useAchievement } from '@/hooks/queries'
import { useOnlineStatus } from '@/hooks/useUtility'
import { invalidateContent } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { createSignedUrl } from '@/services/profile'
import { deleteAchievement, setAchievementPinned } from '@/services/achievements'
import { formatBytes, formatDateLong, formatTimestamp } from '@/lib/utils'
import type { MediaAsset } from '@/types/domain'

async function openMedia(asset: MediaAsset) {
  const url = await createSignedUrl(asset.storagePath)
  if (!url) throw new Error('Could not create a download link.')
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function AchievementDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const query = useAchievement(id)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [lightbox, setLightbox] = useState<MediaAsset | null>(null)
  const [openingId, setOpeningId] = useState<string | null>(null)

  const pinMutation = useMutation({
    mutationFn: (pinned: boolean) => setAchievementPinned(id!, pinned),
    onSuccess: async (_data, pinned) => {
      await invalidateContent(queryClient)
      toast.success(pinned ? 'Pinned to your timeline' : 'Unpinned from your timeline')
    },
    onError: (error) => toast.error('Could not update pin', getErrorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteAchievement(id!),
    onSuccess: async () => {
      await invalidateContent(queryClient)
      toast.success('Achievement deleted', 'The photos and documents attached to it remain in your Memory Vault.')
      navigate('/achievements', { replace: true })
    },
    onError: (error) => {
      setConfirmDelete(false)
      toast.error('Could not delete the achievement', getErrorMessage(error))
    },
  })

  async function handleOpen(asset: MediaAsset) {
    setOpeningId(asset.id)
    try {
      await openMedia(asset)
    } catch (error) {
      toast.error('Could not open the file', getErrorMessage(error))
    } finally {
      setOpeningId(null)
    }
  }

  if (query.isLoading) return <LoadingState label="Opening your achievement…" />

  if (query.isError || !query.data) {
    const notFound = (query.error as { code?: string } | null)?.code === 'NOT_FOUND'
    return (
      <>
        <PageHeader eyebrow="Achievement" title={notFound ? 'We couldn’t find that achievement' : 'Achievement'} />
        {notFound ? (
          <EmptyState
            icon={Trophy}
            title="It may have been deleted"
            description="Head back to your achievements to see what’s still on the shelf."
            action={
              <Button asChild colorPalette="teal" size="sm">
                <RouterLink to="/achievements">Back to achievements</RouterLink>
              </Button>
            }
          />
        ) : (
          <ErrorState description={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />
        )}
      </>
    )
  }

  const achievement = query.data
  const category = achievement.category
  const media = achievement.media ?? []
  const photos = media.filter((m) => m.kind === 'image')
  const documents = media.filter((m) => m.kind === 'document')
  const cover = photos.find((m) => m.id === achievement.coverMediaId) ?? photos[0] ?? null
  const otherPhotos = photos.filter((p) => p.id !== cover?.id)
  const journals = achievement.linkedJournals ?? []

  return (
    <>
      <Box mb="5">
        <Button asChild variant="ghost" size="sm" color="fg.muted" ml="-2">
          <RouterLink to="/achievements">
            <ArrowLeft size={16} /> All achievements
          </RouterLink>
        </Button>
      </Box>

      <Surface overflow="hidden" mb="6">
        <AspectRatio ratio={{ base: 16 / 10, md: 21 / 9 }} bg="bg.muted">
          {cover ? (
            <Box
              as="button"
              onClick={() => setLightbox(cover)}
              cursor="zoom-in"
              w="100%"
              h="100%"
              aria-label={`View photo: ${cover.caption || cover.fileName}`}
            >
              <SignedImage path={cover.storagePath} alt={achievement.title} />
            </Box>
          ) : (
            <Box
              w="100%"
              h="100%"
              display="flex"
              alignItems="center"
              justifyContent="center"
              css={{
                background: category
                  ? `linear-gradient(135deg, ${hexAlpha(category.color, 0.28)}, ${hexAlpha(category.color, 0.06)})`
                  : 'linear-gradient(135deg, var(--chakra-colors-teal-100), var(--chakra-colors-orange-100))',
              }}
            >
              <Circle size="20" bg="bg.panel" color={category?.color ?? 'teal.700'} boxShadow="card">
                <Trophy size={30} aria-hidden="true" />
              </Circle>
            </Box>
          )}
        </AspectRatio>

        <Box p={{ base: '5', md: '8' }}>
          <Flex direction={{ base: 'column', md: 'row' }} gap="5" justify="space-between" align={{ base: 'stretch', md: 'flex-start' }}>
            <VStack align="flex-start" gap="3" flex="1" minW="0">
              <HStack gap="2" wrap="wrap">
                {category ? <CategoryChip category={category} size="md" /> : null}
                {achievement.isPinned ? (
                  <Pill bg="orange.subtle" color="orange.fg">
                    <Pin size={12} /> Pinned
                  </Pill>
                ) : null}
              </HStack>
              <Heading
                as="h1"
                fontFamily="heading"
                fontWeight="500"
                fontSize={{ base: '2rem', md: '2.75rem' }}
                lineHeight="1.08"
                letterSpacing="-0.025em"
                color="fg"
              >
                {achievement.title}
              </Heading>
              <HStack gap="4" wrap="wrap" fontSize="sm" color="fg.muted">
                <HStack gap="1.5">
                  <CalendarDays size={15} aria-hidden="true" />
                  <Text as="span">{formatDateLong(achievement.achievedOn)}</Text>
                </HStack>
                {achievement.quantity > 1 ? (
                  <Pill bg="teal.subtle" color="teal.fg">
                    Counts as {achievement.quantity}
                  </Pill>
                ) : null}
              </HStack>
            </VStack>

            <VStack align={{ base: 'stretch', md: 'flex-end' }} gap="2" flexShrink={0}>
              <HStack gap="2" wrap="wrap">
                <Button asChild size="sm" variant="outline">
                  <RouterLink to={`/achievements/${achievement.id}/edit`}>
                    <Pencil size={14} /> Edit
                  </RouterLink>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => pinMutation.mutate(!achievement.isPinned)}
                  loading={pinMutation.isPending}
                >
                  {achievement.isPinned ? <PinOff size={14} /> : <Pin size={14} />}
                  {achievement.isPinned ? 'Unpin' : 'Pin'}
                </Button>
                <IconButton
                  aria-label="Delete achievement"
                  title="Delete achievement"
                  size="sm"
                  variant="ghost"
                  color="fg.subtle"
                  _hover={{ color: 'fg.error', bg: 'bg.error' }}
                  onClick={() => setConfirmDelete(true)}
                  disabled={!online}
                >
                  <Trash2 size={16} />
                </IconButton>
              </HStack>
              <Text fontSize="xs" color="fg.subtle" display={{ base: 'none', md: 'block' }}>
                Recorded {formatTimestamp(achievement.createdAt)}
              </Text>
            </VStack>
          </Flex>

          {achievement.description ? (
            <Box mt="6" pt="6" borderTopWidth="1px" borderColor="border.muted" maxW="760px">
              <Text
                fontSize={{ base: '1rem', md: '1.06rem' }}
                lineHeight="1.8"
                color="fg"
                whiteSpace="pre-wrap"
                css={{ overflowWrap: 'anywhere' }}
              >
                {achievement.description}
              </Text>
            </Box>
          ) : (
            <Box mt="6" pt="6" borderTopWidth="1px" borderColor="border.muted" maxW="760px">
              <Text fontSize="sm" color="fg.subtle" fontStyle="italic">
                No story written for this achievement yet.{' '}
                <RouterLink to={`/achievements/${achievement.id}/edit`} style={{ color: 'var(--chakra-colors-teal-600)', fontWeight: 600 }}>
                  Add one
                </RouterLink>
                .
              </Text>
            </Box>
          )}
        </Box>
      </Surface>

      <Box display="grid" gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1.5fr) minmax(0, 1fr)' }} gap={{ base: '6', lg: '7' }} alignItems="start">
        <VStack align="stretch" gap="6" minW="0">
          {otherPhotos.length > 0 ? (
            <Box as="section">
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.4rem" mb="3">
                More photos
              </Heading>
              <SimpleGrid columns={{ base: 2, sm: 3 }} gap="3">
                {otherPhotos.map((photo) => (
                  <AspectRatio key={photo.id} ratio={1}>
                    <Box
                      as="button"
                      borderRadius="xl"
                      overflow="hidden"
                      bg="bg.muted"
                      borderWidth="1px"
                      borderColor="border"
                      cursor="zoom-in"
                      onClick={() => setLightbox(photo)}
                      aria-label={`View photo: ${photo.caption || photo.fileName}`}
                    >
                      <SignedImage path={photo.storagePath} alt={photo.caption || photo.fileName} />
                    </Box>
                  </AspectRatio>
                ))}
              </SimpleGrid>
            </Box>
          ) : null}

          {documents.length > 0 ? (
            <Box as="section">
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.4rem" mb="3">
                Documents
              </Heading>
              <VStack align="stretch" gap="2.5">
                {documents.map((doc) => (
                  <Surface key={doc.id} p="3.5" display="flex" alignItems="center" gap="3.5">
                    <Circle size="10" bg="bg.muted" color="fg.muted" flexShrink={0}>
                      <FileText size={18} aria-hidden="true" />
                    </Circle>
                    <Box flex="1" minW="0">
                      <Text fontSize="sm" fontWeight="600" truncate title={doc.fileName}>
                        {doc.caption || doc.fileName}
                      </Text>
                      <Text fontSize="xs" color="fg.subtle" truncate>
                        {doc.fileName} · {formatBytes(doc.sizeBytes)}
                      </Text>
                    </Box>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => void handleOpen(doc)}
                      loading={openingId === doc.id}
                      flexShrink={0}
                    >
                      <Download size={13} /> Open
                    </Button>
                  </Surface>
                ))}
              </VStack>
            </Box>
          ) : null}

          {otherPhotos.length === 0 && documents.length === 0 && photos.length === 0 ? (
            <Surface p="5">
              <Text fontSize="sm" color="fg.muted" lineHeight="1.6">
                No photos or documents attached yet. A certificate, a medal, a screenshot or a favourite song lyric all
                make the memory richer.{' '}
                <RouterLink to={`/achievements/${achievement.id}/edit`} style={{ color: 'var(--chakra-colors-teal-600)', fontWeight: 600 }}>
                  Add attachments
                </RouterLink>
                .
              </Text>
            </Surface>
          ) : null}
        </VStack>

        <VStack align="stretch" gap="6" minW="0">
          <Surface p="5">
            <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.4rem" mb="1">
              Journal entries
            </Heading>
            <Text fontSize="sm" color="fg.muted" mb="4" lineHeight="1.55">
              Reflections connected to this achievement.
            </Text>
            {journals.length === 0 ? (
              <Text fontSize="sm" color="fg.subtle" lineHeight="1.6" mb="4">
                None yet. Write about how this achievement came to be, or what it meant to you.
              </Text>
            ) : (
              <VStack align="stretch" gap="2" mb="4">
                {journals.map((journal) => (
                  <RouterBox
                    key={journal.id}
                    to={`/journal/${journal.id}`}
                    display="block"
                    px="3.5"
                    py="3"
                    borderRadius="xl"
                    borderWidth="1px"
                    borderColor="border"
                    _hover={{ borderColor: 'teal.300', bg: 'bg.subtle' }}
                    css={{ textDecoration: 'none' }}
                  >
                    <Text fontSize="sm" fontWeight="600" color="fg" lineClamp={1}>
                      {journal.title || 'Untitled entry'}
                    </Text>
                    <Text fontSize="xs" color="fg.subtle" mt="0.5">
                      {formatDateLong(journal.entryDate)}
                    </Text>
                  </RouterBox>
                ))}
              </VStack>
            )}
            <Button asChild variant="outline" size="sm" w="100%">
              <RouterLink to={`/journal/new?achievement=${achievement.id}`}>
                <Feather size={14} /> Write a journal entry
              </RouterLink>
            </Button>
          </Surface>
        </VStack>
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
              <Button variant="outline" onClick={() => void handleOpen(lightbox)} loading={openingId === lightbox.id}>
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
            <Text fontSize="xs" color="fg.subtle" px="4" py="2.5">
              {lightbox.fileName} · {formatBytes(lightbox.sizeBytes)}
              {lightbox.takenOn ? ` · Taken ${formatDateLong(lightbox.takenOn)}` : ''}
            </Text>
          </Box>
        ) : null}
      </AppDialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this achievement?"
        description={`“${achievement.title}” will be permanently removed from your journal, timeline and insights. Its attached media stays in your Memory Vault. This can’t be undone.`}
        confirmLabel="Delete achievement"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </>
  )
}
