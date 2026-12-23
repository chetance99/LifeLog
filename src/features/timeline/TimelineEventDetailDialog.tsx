import { useState } from 'react'
import { AspectRatio, Box, Button, HStack, SimpleGrid, Spinner, Text, VStack } from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Download, Flag, Pencil, Pin, PinOff, Sparkles, Trash2 } from 'lucide-react'
import { AppDialog, ConfirmDialog, InlineError, Pill } from '@/components/ui/primitives'
import { SignedImage } from '@/components/media/SignedImage'
import { toast } from '@/components/ui/toaster'
import { useTimelineEvent } from '@/hooks/queries'
import { invalidateContent } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { createSignedUrl } from '@/services/profile'
import { deleteTimelineEvent, setTimelineItemPinned } from '@/services/timeline'
import { formatBytes, formatDateLong } from '@/lib/utils'
import type { MediaAsset } from '@/types/domain'

export function TimelineEventDetailDialog({
  eventId,
  onOpenChange,
  onEdit,
}: {
  eventId: string | null
  onOpenChange: (open: boolean) => void
  onEdit: (eventId: string) => void
}) {
  const queryClient = useQueryClient()
  const query = useTimelineEvent(eventId ?? undefined, Boolean(eventId))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const event = query.data

  const pinMutation = useMutation({
    mutationFn: (pinned: boolean) => setTimelineItemPinned('life_event', eventId!, pinned),
    onSuccess: async (_data, pinned) => {
      await invalidateContent(queryClient)
      toast.success(pinned ? 'Moment pinned to your timeline' : 'Moment unpinned')
    },
    onError: (error) => toast.error('Could not update pin', getErrorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteTimelineEvent(eventId!),
    onSuccess: async () => {
      await invalidateContent(queryClient)
      toast.success('Moment deleted', 'Any photos attached to it remain in your Memory Vault.')
      setConfirmDelete(false)
      onOpenChange(false)
    },
    onError: (error) => {
      setConfirmDelete(false)
      toast.error('Could not delete the moment', getErrorMessage(error))
    },
  })

  async function handleOpen(asset: MediaAsset) {
    setOpeningId(asset.id)
    try {
      const url = await createSignedUrl(asset.storagePath)
      if (!url) throw new Error('Could not create a download link.')
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      toast.error('Could not open the file', getErrorMessage(error))
    } finally {
      setOpeningId(null)
    }
  }

  const photos = (event?.media ?? []).filter((m) => m.kind === 'image')
  const documents = (event?.media ?? []).filter((m) => m.kind === 'document')

  return (
    <>
      <AppDialog
        open={Boolean(eventId)}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) onOpenChange(false)
        }}
        title={event?.title ?? 'Moment'}
        size="lg"
        footer={
          event ? (
            <>
              <Button
                variant="ghost"
                color="fg.muted"
                onClick={() => pinMutation.mutate(!event.isPinned)}
                loading={pinMutation.isPending}
              >
                {event.isPinned ? <PinOff size={15} /> : <Pin size={15} />}
                {event.isPinned ? 'Unpin' : 'Pin'}
              </Button>
              <Box flex="1" display={{ base: 'none', sm: 'block' }} />
              <Button
                variant="ghost"
                color="fg.error"
                _hover={{ bg: 'bg.error' }}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={15} /> Delete
              </Button>
              <Button
                colorPalette="teal"
                onClick={() => {
                  onOpenChange(false)
                  onEdit(event.id)
                }}
              >
                <Pencil size={15} /> Edit
              </Button>
            </>
          ) : null
        }
      >
        {query.isLoading ? (
          <HStack justify="center" py="10">
            <Spinner color="teal.500" />
          </HStack>
        ) : query.isError || !event ? (
          <InlineError>
            {query.isError ? getErrorMessage(query.error) : 'This moment could not be found. It may have been deleted.'}
          </InlineError>
        ) : (
          <VStack align="stretch" gap="4">
            <HStack gap="2.5" wrap="wrap">
              <Pill
                bg={event.eventKind === 'milestone' ? 'orange.subtle' : 'teal.subtle'}
                color={event.eventKind === 'milestone' ? 'orange.fg' : 'teal.fg'}
              >
                {event.eventKind === 'milestone' ? <Flag size={12} /> : <Sparkles size={12} />}
                {event.eventKind === 'milestone' ? 'Milestone' : 'Life event'}
              </Pill>
              <Pill bg="bg.subtle" color="fg.muted">
                <CalendarDays size={12} /> {formatDateLong(event.eventDate)}
              </Pill>
              {event.isPinned ? (
                <Pill bg="bg.subtle" color="fg.muted">
                  <Pin size={12} /> Pinned
                </Pill>
              ) : null}
            </HStack>

            {event.description ? (
              <Text fontSize="md" lineHeight="1.8" color="fg" whiteSpace="pre-wrap" css={{ overflowWrap: 'anywhere' }}>
                {event.description}
              </Text>
            ) : (
              <Text fontSize="sm" color="fg.subtle" fontStyle="italic">
                No story added for this moment yet.
              </Text>
            )}

            {photos.length > 0 ? (
              <SimpleGrid columns={photos.length === 1 ? 1 : 2} gap="3">
                {photos.map((photo) => (
                  <AspectRatio key={photo.id} ratio={photos.length === 1 ? 16 / 10 : 1}>
                    <Box borderRadius="xl" overflow="hidden" bg="bg.muted">
                      <SignedImage path={photo.storagePath} alt={photo.caption || photo.fileName} />
                    </Box>
                  </AspectRatio>
                ))}
              </SimpleGrid>
            ) : null}

            {documents.length > 0 ? (
              <VStack align="stretch" gap="2">
                {documents.map((doc) => (
                  <HStack
                    key={doc.id}
                    justify="space-between"
                    gap="3"
                    px="3.5"
                    py="2.5"
                    borderRadius="xl"
                    borderWidth="1px"
                    borderColor="border"
                    bg="bg.subtle"
                  >
                    <Box minW="0">
                      <Text fontSize="sm" fontWeight="500" truncate>
                        {doc.caption || doc.fileName}
                      </Text>
                      <Text fontSize="xs" color="fg.subtle">
                        {formatBytes(doc.sizeBytes)}
                      </Text>
                    </Box>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => void handleOpen(doc)}
                      loading={openingId === doc.id}
                    >
                      <Download size={13} /> Open
                    </Button>
                  </HStack>
                ))}
              </VStack>
            ) : null}
          </VStack>
        )}
      </AppDialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this moment?"
        description={`“${event?.title ?? 'This moment'}” will be removed from your timeline. Attached photos stay in your Memory Vault. This can’t be undone.`}
        confirmLabel="Delete moment"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </>
  )
}
