import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AspectRatio,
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
  Spinner,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  Download,
  ExternalLink,
  File,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  ImagePlus,
  Images,
  Link2,
  Link as LinkIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  Unlink,
  Upload,
  X,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { SignedImage } from '@/components/media/SignedImage'
import {
  AppDialog,
  EmptyState,
  ErrorState,
  InlineError,
  PageHeader,
  Pill,
  RouterBox,
  Surface,
} from '@/components/ui/primitives'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  useAchievements,
  useAllTimelineEvents,
  useCollections,
  useJournalEntries,
  useMediaLinks,
  useVaultMedia,
} from '@/hooks/queries'
import { useDebouncedValue, useOnlineStatus } from '@/hooks/useUtility'
import { CATEGORY_COLOR_CHOICES, MEDIA_ACCEPT } from '@/lib/constants'
import { validateMediaFile } from '@/lib/media-validation'
import { invalidateContent, qk } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { formatBytes, formatDate, formatTimestamp, todayIso } from '@/lib/utils'
import {
  deleteMediaAsset,
  uploadMediaFile,
} from '@/services/profile'
import {
  createCollection,
  deleteCollection,
  linkMediaToEntity,
  renameCollection,
  unlinkMediaFromEntity,
  updateMediaAsset,
  type LinkEntityKind,
  type MediaFilters,
  type MediaWithLinkCount,
} from '@/services/vault'
import { createSignedUrl } from '@/services/profile'
import type { MemoryCollection } from '@/types/domain'

type KindFilter = 'all' | 'image' | 'document'
type AttachmentFilter = 'all' | 'linked' | 'unlinked'

export function VaultPage() {
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [kind, setKind] = useState<KindFilter>('all')
  const [collectionId, setCollectionId] = useState('')
  const [attachment, setAttachment] = useState<AttachmentFilter>('all')

  const [uploadOpen, setUploadOpen] = useState(false)
  const [collectionsOpen, setCollectionsOpen] = useState(false)
  const [selected, setSelected] = useState<MediaWithLinkCount | null>(null)

  const collectionsQuery = useCollections()
  const collections = useMemo(() => collectionsQuery.data ?? [], [collectionsQuery.data])

  const filters = useMemo<MediaFilters>(
    () => ({
      kind,
      collectionId: collectionId || undefined,
      attachment,
      search: debouncedSearch,
    }),
    [kind, collectionId, attachment, debouncedSearch],
  )

  const mediaQuery = useVaultMedia(filters)
  const items = useMemo(() => mediaQuery.data ?? [], [mediaQuery.data])

  // Quick-add links here with `?upload=1`.
  const wantsUpload = searchParams.get('upload') === '1'
  useEffect(() => {
    if (!wantsUpload) return
    setUploadOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('upload')
    setSearchParams(next, { replace: true })
  }, [wantsUpload, searchParams, setSearchParams])

  // If the active collection disappears (deleted or renamed away), show all files.
  useEffect(() => {
    if (!collectionId || collectionsQuery.isLoading) return
    if (!collections.some((c) => c.id === collectionId)) setCollectionId('')
  }, [collectionId, collections, collectionsQuery.isLoading])

  const filtersActive = kind !== 'all' || attachment !== 'all' || Boolean(collectionId) || search.trim().length > 0

  function clearFilters() {
    setSearch('')
    setKind('all')
    setCollectionId('')
    setAttachment('all')
  }

  return (
    <>
      <PageHeader
        eyebrow="Memory Vault"
        title="A safe place for the keepsakes"
        description="Photos, documents, certificates and mementos — private to you, organised into collections, and ready to attach to the moments that matter."
        actions={
          <>
            <Button variant="outline" onClick={() => setCollectionsOpen(true)}>
              <FolderOpen size={16} /> Collections
            </Button>
            <Button colorPalette="teal" onClick={() => setUploadOpen(true)} disabled={!online}>
              <Upload size={16} /> Upload files
            </Button>
          </>
        }
      />

      {!online ? (
        <Surface mb="5" p="3.5" bg="bg.warning" borderColor="orange.300" boxShadow="none">
          <Text fontSize="sm" color="fg.warning">
            You’re offline. Your saved Vault files are not available offline — reconnect to browse, upload or edit.
          </Text>
        </Surface>
      ) : null}

      {/* Collections strip */}
      <Flex gap="2" mb="4" className="ll-hscroll" pb="1" align="center">
        <Button
          size="sm"
          flexShrink={0}
          borderRadius="full"
          variant={collectionId === '' ? 'solid' : 'outline'}
          colorPalette={collectionId === '' ? 'teal' : 'gray'}
          onClick={() => setCollectionId('')}
        >
          All files
        </Button>
        {collections.map((collection) => {
          const active = collectionId === collection.id
          return (
            <Button
              key={collection.id}
              size="sm"
              flexShrink={0}
              borderRadius="full"
              variant={active ? 'solid' : 'outline'}
              colorPalette={active ? 'teal' : 'gray'}
              onClick={() => setCollectionId(active ? '' : collection.id)}
            >
              <Box
                w="8px"
                h="8px"
                borderRadius="full"
                bg={active ? 'whiteAlpha.800' : collection.color}
                aria-hidden="true"
              />
              {collection.name}
            </Button>
          )
        })}
        <Button
          size="sm"
          flexShrink={0}
          borderRadius="full"
          variant="ghost"
          color="fg.muted"
          onClick={() => setCollectionsOpen(true)}
        >
          <FolderPlus size={14} /> New collection
        </Button>
      </Flex>

      {/* Filters */}
      <Surface p={{ base: '4', md: '4' }} mb="5">
        <Flex gap="3" direction={{ base: 'column', md: 'row' }} align={{ base: 'stretch', md: 'center' }}>
          <Box position="relative" flex="1" minW="180px">
            <Box
              position="absolute"
              left="3"
              top="50%"
              transform="translateY(-50%)"
              color="fg.subtle"
              pointerEvents="none"
              aria-hidden="true"
            >
              <Search size={16} />
            </Box>
            <Input
              pl="9"
              placeholder="Search by file name or caption…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search your Vault"
            />
          </Box>
          <NativeSelect.Root size="md" w={{ base: '100%', md: '150px' }} flexShrink={0}>
            <NativeSelect.Field
              aria-label="Filter by file type"
              value={kind}
              onChange={(event) => setKind(event.target.value as KindFilter)}
            >
              <option value="all">All types</option>
              <option value="image">Photos</option>
              <option value="document">Documents</option>
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
          <NativeSelect.Root size="md" w={{ base: '100%', md: '168px' }} flexShrink={0}>
            <NativeSelect.Field
              aria-label="Filter by links"
              value={attachment}
              onChange={(event) => setAttachment(event.target.value as AttachmentFilter)}
            >
              <option value="all">Any attachment</option>
              <option value="linked">Linked to a story</option>
              <option value="unlinked">Not linked yet</option>
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
        </Flex>
        {filtersActive ? (
          <Flex justify="space-between" align="center" gap="3" mt="3" wrap="wrap">
            <Text fontSize="xs" color="fg.subtle">
              Showing {items.length} {items.length === 1 ? 'file' : 'files'}
              {mediaQuery.isFetching ? ' · updating…' : ''}
            </Text>
            <Button size="xs" variant="ghost" color="fg.muted" onClick={clearFilters}>
              <X size={13} /> Clear filters
            </Button>
          </Flex>
        ) : items.length > 0 && !mediaQuery.isLoading ? (
          <Text fontSize="xs" color="fg.subtle" mt="3">
            {items.length} {items.length === 1 ? 'file' : 'files'} in your Vault
            {mediaQuery.isFetching ? ' · updating…' : ''}
          </Text>
        ) : null}
      </Surface>

      {mediaQuery.isLoading ? (
        <VaultSkeleton />
      ) : mediaQuery.isError ? (
        <ErrorState
          title="Your Vault could not be loaded"
          description={getErrorMessage(mediaQuery.error)}
          onRetry={() => void mediaQuery.refetch()}
        />
      ) : items.length === 0 ? (
        filtersActive ? (
          <EmptyState
            icon={Search}
            title="No files match those filters"
            description="Try a different search, collection or file type — or clear the filters to see everything in your Vault."
            action={
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Images}
            title="Your Vault is waiting for its first memory"
            description="Upload photos and documents to keep them safe and private. You can attach them to achievements, journal entries and timeline moments, or keep them simply as a collection."
            action={
              <Button colorPalette="teal" onClick={() => setUploadOpen(true)} disabled={!online}>
                <Upload size={16} /> Upload files
              </Button>
            }
          />
        )
      ) : (
        <SimpleGrid columns={{ base: 1, sm: 2, md: 3, xl: 4 }} gap="4">
          {items.map((item) => (
            <VaultCard key={item.id} asset={item} collections={collections} onOpen={() => setSelected(item)} />
          ))}
        </SimpleGrid>
      )}

      {uploadOpen ? (
        <UploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          collections={collections}
          defaultCollectionId={collectionId}
          onUploaded={async () => {
            await invalidateContent(queryClient)
          }}
        />
      ) : null}

      {collectionsOpen ? (
        <CollectionsManagerDialog
          open={collectionsOpen}
          onOpenChange={setCollectionsOpen}
          collections={collections}
        />
      ) : null}

      {selected ? (
        <MediaDetailDialog
          key={selected.id}
          asset={selected}
          collections={collections}
          onOpenChange={(open) => {
            if (!open) setSelected(null)
          }}
          onUpdated={(next) => setSelected(next)}
          onDeleted={async () => {
            await invalidateContent(queryClient)
            setSelected(null)
          }}
        />
      ) : null}
    </>
  )
}

// ---------------------------------------------------------------------------
// Shared hooks
// ---------------------------------------------------------------------------

// Dialogs share the same invalidation rules as the rest of the app.
function useInvalidateVault() {
  const queryClient = useQueryClient()
  return async () => {
    await invalidateContent(queryClient)
  }
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

function VaultCard({
  asset,
  collections,
  onOpen,
}: {
  asset: MediaWithLinkCount
  collections: MemoryCollection[]
  onOpen: () => void
}) {
  const collection = collections.find((c) => c.id === asset.collectionId)
  const title = asset.caption.trim() || asset.fileName
  const isImage = asset.kind === 'image'

  return (
    <Box
      as="button"
      onClick={onOpen}
      textAlign="left"
      w="100%"
      h="100%"
      display="flex"
      flexDirection="column"
      bg="bg.panel"
      borderWidth="1px"
      borderColor="border"
      borderRadius="2xl"
      boxShadow="card"
      overflow="hidden"
      className="ll-lift"
      aria-label={`Open ${title}`}
      css={{ cursor: 'pointer' }}
    >
      <Box w="100%" position="relative" bg="bg.subtle">
        <AspectRatio ratio={4 / 3}>
          <Box w="100%" h="100%" overflow="hidden">
            {isImage ? (
              <SignedImage path={asset.storagePath} alt={title} />
            ) : (
              <VStack justify="center" gap="2" color="fg.muted" p="4" textAlign="center" h="100%">
                <Circle size="12" bg="bg.muted" color="fg.subtle">
                  <FileText size={22} aria-hidden="true" />
                </Circle>
                <Text fontSize="xs" fontWeight="600" lineClamp={2} wordBreak="break-all" color="fg.muted">
                  {asset.fileName}
                </Text>
              </VStack>
            )}
          </Box>
        </AspectRatio>
        <Pill
          position="absolute"
          top="2.5"
          left="2.5"
          bg="bg.panel"
          color="fg.muted"
          borderColor="border"
          boxShadow="card"
        >
          {isImage ? <Images size={12} aria-hidden="true" /> : <File size={12} aria-hidden="true" />}
          {isImage ? formatBytes(asset.sizeBytes) : asset.fileName.split('.').pop()?.toUpperCase().slice(0, 5) || 'DOC'}
        </Pill>
        {asset.linkCount > 0 ? (
          <Pill
            position="absolute"
            top="2.5"
            right="2.5"
            bg="teal.700"
            color="white"
            _dark={{ bg: 'teal.300', color: 'teal.950' }}
          >
            <Link2 size={12} aria-hidden="true" /> {asset.linkCount}
          </Pill>
        ) : null}
      </Box>
      <Box p="3.5" flex="1" display="flex" flexDirection="column" gap="1.5" minW="0" w="100%">
        <Text fontSize="sm" fontWeight="600" color="fg" lineClamp={1} title={title}>
          {title}
        </Text>
        <HStack gap="2" fontSize="xs" color="fg.subtle" wrap="wrap">
          <Text as="span">{formatDate(asset.takenOn ?? asset.createdAt, 'MMM d, yyyy')}</Text>
          {!isImage ? (
            <>
              <Text as="span" aria-hidden="true">
                ·
              </Text>
              <Text as="span">{formatBytes(asset.sizeBytes)}</Text>
            </>
          ) : null}
        </HStack>
        {collection ? (
          <HStack gap="1.5" fontSize="xs" color="fg.muted" minW="0">
            <Box w="7px" h="7px" borderRadius="full" bg={collection.color} flexShrink={0} aria-hidden="true" />
            <Text truncate>{collection.name}</Text>
          </HStack>
        ) : null}
      </Box>
    </Box>
  )
}

function VaultSkeleton() {
  return (
    <SimpleGrid columns={{ base: 1, sm: 2, md: 3, xl: 4 }} gap="4" aria-label="Loading Memory Vault" role="status">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <Box key={i} borderRadius="2xl" overflow="hidden" borderWidth="1px" borderColor="border" bg="bg.panel">
          <AspectRatio ratio={4 / 3}>
            <Box bg="bg.muted" className="ll-pulse" />
          </AspectRatio>
          <Box p="3.5">
            <Box h="14px" w="75%" bg="bg.muted" borderRadius="full" mb="2" className="ll-pulse" />
            <Box h="11px" w="45%" bg="bg.subtle" borderRadius="full" className="ll-pulse" />
          </Box>
        </Box>
      ))}
    </SimpleGrid>
  )
}

// ---------------------------------------------------------------------------
// Upload dialog
// ---------------------------------------------------------------------------

function UploadDialog({
  open,
  onOpenChange,
  collections,
  defaultCollectionId,
  onUploaded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  collections: MemoryCollection[]
  defaultCollectionId: string
  onUploaded: () => Promise<void>
}) {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [collectionId, setCollectionId] = useState(defaultCollectionId)
  const [dragging, setDragging] = useState(false)
  const [progress, setProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 })
  const [error, setError] = useState<string | null>(null)

  const previews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files],
  )
  useEffect(() => {
    return () => {
      for (const preview of previews) URL.revokeObjectURL(preview.url)
    }
  }, [previews])

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list)
    const accepted: File[] = []
    const messages: string[] = []
    for (const file of incoming) {
      if (files.length + accepted.length >= 60) {
        messages.push('You can upload up to 60 files at once.')
        break
      }
      const check = validateMediaFile(file)
      if (!check.ok) {
        messages.push(check.error ?? `${file.name} is not supported.`)
        continue
      }
      const duplicate = [...files, ...accepted].some(
        (f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified,
      )
      if (!duplicate) accepted.push(file)
    }
    if (accepted.length > 0) {
      setFiles((prev) => [...prev, ...accepted])
      setError(null)
    }
    if (messages.length > 0) {
      toast.error('Some files were not added', messages.slice(0, 3).join(' '))
    }
  }

  const mutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('You need to be signed in.')
      const failures: string[] = []
      let uploaded = 0
      const total = files.length
      setProgress({ current: 0, total })
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i]
        setProgress({ current: i + 1, total })
        try {
          await uploadMediaFile(user.id, file, collectionId || null)
          uploaded += 1
        } catch (uploadError) {
          failures.push(`${file.name}: ${getErrorMessage(uploadError)}`)
        }
      }
      return { uploaded, failures, total }
    },
    onSuccess: async (result) => {
      if (result.uploaded > 0) await onUploaded()
      if (result.failures.length > 0) {
        toast.error(
          result.uploaded > 0 ? 'Some files could not be uploaded' : 'Upload failed',
          `${result.failures.slice(0, 2).join(' ')}${result.failures.length > 2 ? ` (+${result.failures.length - 2} more)` : ''}`,
        )
      }
      if (result.uploaded > 0) {
        toast.success(
          `${result.uploaded} ${result.uploaded === 1 ? 'file' : 'files'} added to your Vault`,
          result.failures.length === 0 ? 'They’re private to your account.' : 'The successful files are ready to use.',
        )
      }
      if (result.uploaded > 0 && result.failures.length === 0) {
        onOpenChange(false)
      } else if (result.uploaded > 0) {
        // Keep only the failed files queued so they can be retried.
        const failedNames = new Set(result.failures.map((entry) => entry.split(':')[0]))
        setFiles((prev) => prev.filter((file) => failedNames.has(file.name)))
      }
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const uploading = mutation.isPending
  const progressPercent = progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0)

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!uploading) onOpenChange(next)
      }}
      title="Upload to your Vault"
      description="Files stay private to your account. Photos and documents can be attached to entries later."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={uploading}>
            Cancel
          </Button>
          <Button
            colorPalette="teal"
            onClick={() => {
              if (files.length === 0) {
                setError('Choose at least one file to upload.')
                return
              }
              setError(null)
              mutation.mutate()
            }}
            loading={uploading}
            loadingText={progress.total > 0 ? `Uploading ${progress.current} of ${progress.total}…` : 'Uploading…'}
            disabled={!online || files.length === 0}
          >
            <Upload size={15} /> Upload {files.length > 0 ? `${files.length} ${files.length === 1 ? 'file' : 'files'}` : 'files'}
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="4">
        {!online ? (
          <InlineError>You’re offline. Reconnect to upload files to your Vault.</InlineError>
        ) : null}
        {error ? <InlineError>{error}</InlineError> : null}

        <Field.Root>
          <Field.Label htmlFor="vault-upload-collection">Add to collection</Field.Label>
          <NativeSelect.Root disabled={uploading}>
            <NativeSelect.Field
              id="vault-upload-collection"
              value={collectionId}
              onChange={(event) => setCollectionId(event.target.value)}
            >
              <option value="">No collection</option>
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
          <Field.HelperText>You can change this for each file afterwards.</Field.HelperText>
        </Field.Root>

        <Input
          ref={inputRef}
          type="file"
          multiple
          accept={MEDIA_ACCEPT}
          display="none"
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files)
            event.target.value = ''
          }}
          aria-label="Choose files to upload"
        />

        <Box
          onDragOver={(event) => {
            event.preventDefault()
            if (!uploading) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            if (!uploading && event.dataTransfer.files.length > 0) addFiles(event.dataTransfer.files)
          }}
          borderWidth="1px"
          borderStyle="dashed"
          borderColor={dragging ? 'teal.500' : 'border.emphasized'}
          bg={dragging ? 'teal.subtle' : 'bg.subtle'}
          borderRadius="xl"
          p="4"
          transition="background 150ms ease, border-color 150ms ease"
        >
          {files.length === 0 ? (
            <VStack gap="2" py="4" textAlign="center">
              <Circle size="11" bg="teal.subtle" color="teal.fg">
                <ImagePlus size={20} aria-hidden="true" />
              </Circle>
              <VStack gap="0.5">
                <Text fontSize="sm" fontWeight="600" color="fg">
                  Drag files here, or choose them from your device
                </Text>
                <Text fontSize="xs" color="fg.muted" maxW="380px">
                  JPEG, PNG, WebP, GIF or AVIF up to 8 MB. PDF, Office and text documents up to 20 MB.
                </Text>
              </VStack>
              <Button
                size="sm"
                variant="outline"
                onClick={() => inputRef.current?.click()}
                disabled={uploading || !online}
                mt="1"
              >
                <Plus size={15} /> Choose files
              </Button>
            </VStack>
          ) : (
            <>
              <Flex justify="space-between" align="center" gap="3" mb="3" wrap="wrap">
                <Text fontSize="sm" fontWeight="600" color="fg">
                  {files.length} {files.length === 1 ? 'file' : 'files'} ready · {formatBytes(totalBytes)}
                </Text>
                <HStack gap="2">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => inputRef.current?.click()}
                    disabled={uploading || files.length >= 60 || !online}
                  >
                    <Plus size={13} /> Add more
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    color="fg.muted"
                    onClick={() => setFiles([])}
                    disabled={uploading}
                  >
                    Clear all
                  </Button>
                </HStack>
              </Flex>
              <SimpleGrid columns={{ base: 2, sm: 3 }} gap="3" maxH="34vh" overflowY="auto" pr="1">
                {previews.map(({ file, url }, index) => {
                  const isImage = file.type.startsWith('image/')
                  return (
                    <Box
                      key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                      borderRadius="lg"
                      overflow="hidden"
                      borderWidth="1px"
                      borderColor="border"
                      bg="bg.panel"
                    >
                      <AspectRatio ratio={4 / 3}>
                        <Box position="relative" bg="bg.muted">
                          {isImage ? (
                            <img
                              src={url}
                              alt={file.name}
                              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            />
                          ) : (
                            <VStack justify="center" gap="1" color="fg.muted" p="2" textAlign="center">
                              <FileText size={22} aria-hidden="true" />
                              <Text fontSize="xs" lineClamp={2} wordBreak="break-all">
                                {file.name}
                              </Text>
                            </VStack>
                          )}
                          <IconButton
                            aria-label={`Remove ${file.name}`}
                            size="2xs"
                            variant="solid"
                            colorPalette="gray"
                            position="absolute"
                            top="1.5"
                            right="1.5"
                            borderRadius="full"
                            onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
                            disabled={uploading}
                          >
                            <X size={12} />
                          </IconButton>
                        </Box>
                      </AspectRatio>
                      <Box px="2.5" py="1.5">
                        <Text fontSize="2xs" color="fg.muted" truncate title={file.name}>
                          {file.name}
                        </Text>
                        <Text fontSize="2xs" color="fg.subtle">
                          {formatBytes(file.size)}
                        </Text>
                      </Box>
                    </Box>
                  )
                })}
              </SimpleGrid>
            </>
          )}
        </Box>

        {uploading ? (
          <Box>
            <Flex justify="space-between" mb="1.5" fontSize="xs" color="fg.muted">
              <Text>Uploading…</Text>
              <Text>
                {progress.current} of {progress.total}
              </Text>
            </Flex>
            <Progress.Root value={progressPercent} size="sm" colorPalette="teal" shape="rounded">
              <Progress.Track bg="bg.muted">
                <Progress.Range />
              </Progress.Track>
            </Progress.Root>
          </Box>
        ) : null}
      </VStack>
    </AppDialog>
  )
}

// ---------------------------------------------------------------------------
// Collections manager
// ---------------------------------------------------------------------------

function ColorSwatches({
  value,
  onChange,
  label,
  disabled,
}: {
  value: string
  onChange: (color: string) => void
  label: string
  disabled?: boolean
}) {
  return (
    <Box role="group" aria-label={label}>
      <Flex gap="2" wrap="wrap">
        {CATEGORY_COLOR_CHOICES.map((color) => {
          const selected = color.toLowerCase() === value.toLowerCase()
          return (
            <Box
              key={color}
              as="button"
              onClick={() => {
                if (!disabled) onChange(color)
              }}
              aria-label={`Colour ${color}`}
              aria-pressed={selected}
              w="30px"
              h="30px"
              borderRadius="full"
              display="flex"
              alignItems="center"
              justifyContent="center"
              color="white"
              style={{ backgroundColor: color }}
              borderWidth="2px"
              borderColor={selected ? 'var(--chakra-colors-fg)' : 'transparent'}
              outline={selected ? '2px solid var(--chakra-colors-bg-panel)' : undefined}
              outlineOffset={selected ? '-4px' : undefined}
              opacity={disabled ? 0.5 : 1}
              cursor={disabled ? 'not-allowed' : 'pointer'}
              transition="transform 120ms ease"
              _hover={disabled ? undefined : { transform: 'scale(1.08)' }}
            >
              {selected ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : null}
            </Box>
          )
        })}
      </Flex>
    </Box>
  )
}

function CollectionsManagerDialog({
  open,
  onOpenChange,
  collections,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  collections: MemoryCollection[]
}) {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()

  const [name, setName] = useState('')
  const [color, setColor] = useState(CATEGORY_COLOR_CHOICES[0])
  const [formError, setFormError] = useState<string | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editColor, setEditColor] = useState(CATEGORY_COLOR_CHOICES[0])
  const [editError, setEditError] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  function invalidateCollections() {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.collections }),
      queryClient.invalidateQueries({ queryKey: ['vault'] }),
    ]).then(() => undefined)
  }

  const createMutation = useMutation({
    mutationFn: () => createCollection(user!.id, { name, color }),
    onSuccess: async (collection) => {
      await invalidateCollections()
      setName('')
      setFormError(null)
      toast.success('Collection created', `“${collection.name}” is ready for files.`)
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  })

  const renameMutation = useMutation({
    mutationFn: (id: string) => renameCollection(id, { name: editName, color: editColor }),
    onSuccess: async () => {
      await invalidateCollections()
      setEditingId(null)
      setEditError(null)
      toast.success('Collection updated')
    },
    onError: (err) => setEditError(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCollection(id),
    onSuccess: async () => {
      await invalidateCollections()
      setConfirmDeleteId(null)
      toast.success('Collection deleted', 'Its files are still in your Vault without a collection.')
    },
    onError: (err) => {
      setConfirmDeleteId(null)
      toast.error('Could not delete the collection', getErrorMessage(err))
    },
  })

  function submitCreate() {
    const clean = name.trim()
    if (!clean) {
      setFormError('Give the collection a name.')
      return
    }
    if (clean.length > 50) {
      setFormError('Keep collection names under 50 characters.')
      return
    }
    setFormError(null)
    createMutation.mutate()
  }

  function startEdit(collection: MemoryCollection) {
    setEditingId(collection.id)
    setEditName(collection.name)
    setEditColor(collection.color)
    setEditError(null)
    setConfirmDeleteId(null)
  }

  function submitEdit() {
    if (!editingId) return
    const clean = editName.trim()
    if (!clean) {
      setEditError('Give the collection a name.')
      return
    }
    if (clean.length > 50) {
      setEditError('Keep collection names under 50 characters.')
      return
    }
    setEditError(null)
    renameMutation.mutate(editingId)
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!createMutation.isPending && !renameMutation.isPending && !deleteMutation.isPending) onOpenChange(next)
      }}
      title="Collections"
      description="Group related photos and documents into collections. Deleting a collection keeps its files in your Vault."
      size="lg"
      footer={
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Done
        </Button>
      }
    >
      <VStack align="stretch" gap="5">
        <Box>
          <Text fontSize="sm" fontWeight="600" mb="2">
            New collection
          </Text>
          <VStack align="stretch" gap="3">
            <Flex gap="2" direction={{ base: 'column', sm: 'row' }}>
              <Input
                placeholder="e.g. Family, Trips, Certificates"
                value={name}
                maxLength={50}
                onChange={(event) => {
                  setName(event.target.value)
                  if (formError) setFormError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    submitCreate()
                  }
                }}
                aria-label="New collection name"
                flex="1"
              />
              <Button
                colorPalette="teal"
                onClick={submitCreate}
                loading={createMutation.isPending}
                disabled={!online || !name.trim()}
                flexShrink={0}
              >
                <Plus size={15} /> Add collection
              </Button>
            </Flex>
            <ColorSwatches value={color} onChange={setColor} label="New collection colour" disabled={!online} />
            {formError ? <InlineError>{formError}</InlineError> : null}
          </VStack>
        </Box>

        <Box borderTopWidth="1px" borderColor="border.muted" pt="4">
          <Text fontSize="sm" fontWeight="600" mb="2.5">
            Your collections {collections.length > 0 ? `(${collections.length})` : ''}
          </Text>
          {collections.length === 0 ? (
            <EmptyState
              icon={Folder}
              title="No collections yet"
              description="Create one above to start grouping your memories."
              compact
            />
          ) : (
            <VStack align="stretch" gap="2.5">
              {collections.map((collection) => {
                const editing = editingId === collection.id
                const confirming = confirmDeleteId === collection.id
                if (editing) {
                  return (
                    <Box
                      key={collection.id}
                      borderWidth="1px"
                      borderColor="teal.400"
                      borderRadius="xl"
                      p="3.5"
                      bg="bg.subtle"
                    >
                      <VStack align="stretch" gap="3">
                        <Input
                          value={editName}
                          maxLength={50}
                          onChange={(event) => {
                            setEditName(event.target.value)
                            if (editError) setEditError(null)
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              submitEdit()
                            }
                          }}
                          aria-label={`Rename ${collection.name}`}
                          autoFocus
                        />
                        <ColorSwatches value={editColor} onChange={setEditColor} label="Collection colour" />
                        {editError ? <InlineError>{editError}</InlineError> : null}
                        <HStack gap="2" justify="flex-end">
                          <Button size="xs" variant="ghost" onClick={() => setEditingId(null)} disabled={renameMutation.isPending}>
                            Cancel
                          </Button>
                          <Button
                            size="xs"
                            colorPalette="teal"
                            onClick={submitEdit}
                            loading={renameMutation.isPending}
                            disabled={!online}
                          >
                            Save
                          </Button>
                        </HStack>
                      </VStack>
                    </Box>
                  )
                }
                return (
                  <Box
                    key={collection.id}
                    borderWidth="1px"
                    borderColor={confirming ? 'border.error' : 'border'}
                    borderRadius="xl"
                    px="3.5"
                    py="2.5"
                    bg={confirming ? 'bg.error' : 'bg.panel'}
                  >
                    {confirming ? (
                      <Flex direction={{ base: 'column', sm: 'row' }} gap="3" align={{ base: 'stretch', sm: 'center' }} justify="space-between">
                        <Text fontSize="sm" color="fg.error">
                          Delete “{collection.name}”? Files inside will stay in your Vault without a collection.
                        </Text>
                        <HStack gap="2" flexShrink={0}>
                          <Button size="xs" variant="ghost" onClick={() => setConfirmDeleteId(null)} disabled={deleteMutation.isPending}>
                            Cancel
                          </Button>
                          <Button
                            size="xs"
                            colorPalette="red"
                            onClick={() => deleteMutation.mutate(collection.id)}
                            loading={deleteMutation.isPending}
                          >
                            Delete
                          </Button>
                        </HStack>
                      </Flex>
                    ) : (
                      <Flex align="center" gap="3">
                        <Circle size="8" bg={collection.color} color="white" flexShrink={0}>
                          <Folder size={15} aria-hidden="true" />
                        </Circle>
                        <Text fontSize="sm" fontWeight="600" flex="1" minW="0" truncate>
                          {collection.name}
                        </Text>
                        <IconButton
                          aria-label={`Rename ${collection.name}`}
                          title="Rename collection"
                          size="xs"
                          variant="ghost"
                          color="fg.subtle"
                          onClick={() => startEdit(collection)}
                          disabled={!online}
                        >
                          <Pencil size={14} />
                        </IconButton>
                        <IconButton
                          aria-label={`Delete ${collection.name}`}
                          title="Delete collection"
                          size="xs"
                          variant="ghost"
                          color="fg.subtle"
                          _hover={{ color: 'fg.error', bg: 'bg.error' }}
                          onClick={() => setConfirmDeleteId(collection.id)}
                          disabled={!online}
                        >
                          <Trash2 size={14} />
                        </IconButton>
                      </Flex>
                    )}
                  </Box>
                )
              })}
            </VStack>
          )}
        </Box>
      </VStack>
    </AppDialog>
  )
}

// ---------------------------------------------------------------------------
// Media detail (lightbox + metadata + links)
// ---------------------------------------------------------------------------

function MediaDetailDialog({
  asset,
  collections,
  onOpenChange,
  onUpdated,
  onDeleted,
}: {
  asset: MediaWithLinkCount
  collections: MemoryCollection[]
  onOpenChange: (open: boolean) => void
  onUpdated: (next: MediaWithLinkCount) => void
  onDeleted: () => Promise<void>
}) {
  const online = useOnlineStatus()
  const invalidate = useInvalidateVault()
  const linksQuery = useMediaLinks(asset.id)
  const links = linksQuery.data

  const [caption, setCaption] = useState(asset.caption)
  const [collectionId, setCollectionId] = useState(asset.collectionId ?? '')
  const [takenOn, setTakenOn] = useState(asset.takenOn ?? '')
  const [formError, setFormError] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<'open' | 'download' | null>(null)
  const [linkPickerOpen, setLinkPickerOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const dirty =
    caption.trim() !== asset.caption ||
    (collectionId || null) !== asset.collectionId ||
    (takenOn || null) !== asset.takenOn

  const saveMutation = useMutation({
    mutationFn: () =>
      updateMediaAsset(asset.id, {
        caption,
        collectionId: collectionId || null,
        takenOn: takenOn || null,
      }),
    onSuccess: async () => {
      const next: MediaWithLinkCount = {
        ...asset,
        caption: caption.trim(),
        collectionId: collectionId || null,
        takenOn: takenOn || null,
      }
      onUpdated(next)
      await invalidate()
      toast.success('File details saved')
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  })

  const unlinkMutation = useMutation({
    mutationFn: (input: { kind: LinkEntityKind; entityId: string; title: string }) =>
      unlinkMediaFromEntity(input.kind, input.entityId, asset.id),
    onSuccess: async (_data, input) => {
      await invalidate()
      toast.success('Link removed', `“${input.title}” no longer uses this file.`)
    },
    onError: (err) => toast.error('Could not remove the link', getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteMediaAsset(asset),
    onSuccess: async () => {
      toast.success('File deleted', 'It was removed from your Vault and any linked entries.')
      await onDeleted()
    },
    onError: (err) => {
      setConfirmDelete(false)
      toast.error('Could not delete the file', getErrorMessage(err))
    },
  })

  function validateAndSave() {
    const clean = caption.trim()
    if (clean.length > 1000) {
      setFormError('Keep captions under 1,000 characters.')
      return
    }
    if (takenOn && !/^\d{4}-\d{2}-\d{2}$/.test(takenOn)) {
      setFormError('Use a valid date.')
      return
    }
    if (takenOn && takenOn > todayIso()) {
      setFormError('The date can’t be in the future.')
      return
    }
    setFormError(null)
    saveMutation.mutate()
  }

  async function handleOriginal(mode: 'open' | 'download') {
    setBusyAction(mode)
    try {
      const url = await createSignedUrl(asset.storagePath)
      if (!url) throw new Error('Could not create a private link for this file.')
      if (mode === 'open') {
        window.open(url, '_blank', 'noopener,noreferrer')
      } else {
        const response = await fetch(url, { cache: 'no-store' })
        if (!response.ok) throw new Error(`Download failed (${response.status}).`)
        const blob = await response.blob()
        const objectUrl = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = objectUrl
        anchor.download = asset.fileName
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000)
      }
    } catch (err) {
      toast.error(mode === 'open' ? 'Could not open the file' : 'Could not download the file', getErrorMessage(err))
    } finally {
      setBusyAction(null)
    }
  }

  const linkCount = links
    ? links.achievements.length + links.journals.length + links.events.length
    : asset.linkCount
  const title = asset.caption.trim() || asset.fileName

  return (
    <>
      <AppDialog
        open
        onOpenChange={(next) => {
          if (!deleteMutation.isPending && !saveMutation.isPending) onOpenChange(next)
        }}
        title={title}
        description={
          asset.kind === 'image'
            ? `${asset.fileName} · ${formatBytes(asset.sizeBytes)}`
            : `Document · ${asset.fileName} · ${formatBytes(asset.sizeBytes)}`
        }
        size="xl"
        footer={
          confirmDelete ? (
            <>
              <Text fontSize="sm" color="fg.error" flex="1" minW="200px">
                Delete this file permanently? It will be removed from your Vault and any linked entries.
              </Text>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)} disabled={deleteMutation.isPending}>
                Cancel
              </Button>
              <Button
                colorPalette="red"
                onClick={() => deleteMutation.mutate()}
                loading={deleteMutation.isPending}
                loadingText="Deleting…"
              >
                <Trash2 size={15} /> Delete permanently
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="ghost"
                color="fg.error"
                _hover={{ bg: 'bg.error' }}
                onClick={() => setConfirmDelete(true)}
                disabled={!online || deleteMutation.isPending}
                mr="auto"
              >
                <Trash2 size={15} /> Delete file
              </Button>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </>
          )
        }
      >
        <Box display="grid" gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1.05fr) minmax(0, 0.95fr)' }} gap={{ base: '5', lg: '6' }} alignItems="start">
          {/* Preview */}
          <VStack align="stretch" gap="3">
            <Box
              borderRadius="xl"
              overflow="hidden"
              bg="bg.subtle"
              borderWidth="1px"
              borderColor="border.muted"
              display="flex"
              alignItems="center"
              justifyContent="center"
              minH={{ base: '180px', lg: '340px' }}
              maxH={{ base: '40vh', lg: '60vh' }}
            >
              {asset.kind === 'image' ? (
                <SignedImage path={asset.storagePath} alt={title} fit="contain" />
              ) : (
                <VStack justify="center" gap="3" p="8" textAlign="center">
                  <Circle size="16" bg="bg.muted" color="fg.subtle">
                    <FileText size={28} aria-hidden="true" />
                  </Circle>
                  <Box>
                    <Text fontSize="sm" fontWeight="600" color="fg" wordBreak="break-all">
                      {asset.fileName}
                    </Text>
                    <Text fontSize="xs" color="fg.subtle" mt="1">
                      {asset.mimeType || 'Document'} · {formatBytes(asset.sizeBytes)}
                    </Text>
                  </Box>
                </VStack>
              )}
            </Box>
            <HStack gap="2" wrap="wrap">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleOriginal('open')}
                loading={busyAction === 'open'}
                disabled={!online || busyAction !== null}
              >
                <ExternalLink size={14} /> Open original
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleOriginal('download')}
                loading={busyAction === 'download'}
                disabled={!online || busyAction !== null}
              >
                <Download size={14} /> Download
              </Button>
            </HStack>
            <VStack align="stretch" gap="1" fontSize="xs" color="fg.subtle" pt="1">
              <Text>Added {formatTimestamp(asset.createdAt)}</Text>
              {asset.width && asset.height ? (
                <Text>
                  {asset.width} × {asset.height} pixels
                </Text>
              ) : null}
            </VStack>
          </VStack>

          {/* Metadata + links */}
          <VStack align="stretch" gap="5" minW="0">
            <Box as="section" aria-label="File details">
              <Heading as="h3" fontFamily="heading" fontWeight="500" fontSize="1.25rem" mb="3">
                Details
              </Heading>
              <VStack align="stretch" gap="3.5">
                <Field.Root invalid={Boolean(formError && caption.trim().length > 1000)}>
                  <Field.Label htmlFor="vault-caption">
                    Caption <Text as="span" color="fg.subtle" fontWeight="400">· optional</Text>
                  </Field.Label>
                  <Textarea
                    id="vault-caption"
                    rows={2}
                    maxLength={1000}
                    placeholder="What do you want to remember about this?"
                    value={caption}
                    onChange={(event) => {
                      setCaption(event.target.value)
                      if (formError) setFormError(null)
                    }}
                    disabled={!online || saveMutation.isPending}
                  />
                  <Field.HelperText>{caption.trim().length}/1000 characters</Field.HelperText>
                </Field.Root>

                <Flex gap="3" direction={{ base: 'column', sm: 'row' }}>
                  <Field.Root flex="1">
                    <Field.Label htmlFor="vault-collection">Collection</Field.Label>
                    <NativeSelect.Root disabled={!online || saveMutation.isPending}>
                      <NativeSelect.Field
                        id="vault-collection"
                        value={collectionId}
                        onChange={(event) => setCollectionId(event.target.value)}
                      >
                        <option value="">No collection</option>
                        {collections.map((collection) => (
                          <option key={collection.id} value={collection.id}>
                            {collection.name}
                          </option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                  </Field.Root>
                  <Field.Root flex="1">
                    <Field.Label htmlFor="vault-taken-on">
                      Date <Text as="span" color="fg.subtle" fontWeight="400">· optional</Text>
                    </Field.Label>
                    <Input
                      id="vault-taken-on"
                      type="date"
                      max={todayIso()}
                      value={takenOn}
                      onChange={(event) => {
                        setTakenOn(event.target.value)
                        if (formError) setFormError(null)
                      }}
                      disabled={!online || saveMutation.isPending}
                    />
                  </Field.Root>
                </Flex>

                {formError ? <InlineError>{formError}</InlineError> : null}

                <Button
                  size="sm"
                  colorPalette="teal"
                  alignSelf="flex-start"
                  onClick={validateAndSave}
                  loading={saveMutation.isPending}
                  disabled={!online || !dirty}
                >
                  <Check size={15} /> Save details
                </Button>
              </VStack>
            </Box>

            <Box as="section" aria-label="Linked entries" borderTopWidth="1px" borderColor="border.muted" pt="4">
              <Flex justify="space-between" align="center" gap="3" mb="3">
                <Heading as="h3" fontFamily="heading" fontWeight="500" fontSize="1.25rem">
                  Linked to{' '}
                  <Text as="span" color="fg.subtle" fontWeight="400" fontSize="md">
                    ({linkCount})
                  </Text>
                </Heading>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => setLinkPickerOpen(true)}
                  disabled={!online}
                >
                  <LinkIcon size={13} /> Link to…
                </Button>
              </Flex>

              {linksQuery.isLoading ? (
                <HStack gap="2" color="fg.subtle" py="2">
                  <Spinner size="xs" color="teal.500" />
                  <Text fontSize="sm">Checking links…</Text>
                </HStack>
              ) : linksQuery.isError ? (
                <Text fontSize="sm" color="fg.error">
                  Could not load linked entries. Close and reopen this file to try again.
                </Text>
              ) : !links ||
                (links.achievements.length === 0 && links.journals.length === 0 && links.events.length === 0) ? (
                <Text fontSize="sm" color="fg.subtle" fontStyle="italic" lineHeight="1.6">
                  Not linked yet. Attach it to an achievement, journal entry or timeline moment — or keep it here as its
                  own memory.
                </Text>
              ) : (
                <VStack align="stretch" gap="4">
                  {links.achievements.length > 0 ? (
                    <LinkedGroup
                      label="Achievements"
                      items={links.achievements.map((item) => ({
                        id: item.id,
                        title: item.title,
                        meta: formatDate(item.date, 'MMM d, yyyy'),
                        to: `/achievements/${item.id}`,
                        kind: 'achievement' as const,
                      }))}
                      disabled={!online || unlinkMutation.isPending}
                      onUnlink={(kind, entityId, itemTitle) => unlinkMutation.mutate({ kind, entityId, title: itemTitle })}
                    />
                  ) : null}
                  {links.journals.length > 0 ? (
                    <LinkedGroup
                      label="Journal entries"
                      items={links.journals.map((item) => ({
                        id: item.id,
                        title: item.title,
                        meta: formatDate(item.date, 'MMM d, yyyy'),
                        to: `/journal/${item.id}`,
                        kind: 'journal' as const,
                      }))}
                      disabled={!online || unlinkMutation.isPending}
                      onUnlink={(kind, entityId, itemTitle) => unlinkMutation.mutate({ kind, entityId, title: itemTitle })}
                    />
                  ) : null}
                  {links.events.length > 0 ? (
                    <LinkedGroup
                      label="Timeline moments"
                      items={links.events.map((item) => ({
                        id: item.id,
                        title: item.title,
                        meta: formatDate(item.date, 'MMM d, yyyy'),
                        to: `/timeline?event=${item.id}`,
                        kind: 'event' as const,
                      }))}
                      disabled={!online || unlinkMutation.isPending}
                      onUnlink={(kind, entityId, itemTitle) => unlinkMutation.mutate({ kind, entityId, title: itemTitle })}
                    />
                  ) : null}
                </VStack>
              )}
            </Box>
          </VStack>
        </Box>
      </AppDialog>

      {linkPickerOpen ? (
        <LinkPickerDialog
          open={linkPickerOpen}
          onOpenChange={setLinkPickerOpen}
          asset={asset}
          existing={{
            achievement: new Set((links?.achievements ?? []).map((item) => item.id)),
            journal: new Set((links?.journals ?? []).map((item) => item.id)),
            event: new Set((links?.events ?? []).map((item) => item.id)),
          }}
          onLinked={async () => {
            await invalidate()
          }}
        />
      ) : null}
    </>
  )
}

function LinkedGroup({
  label,
  items,
  disabled,
  onUnlink,
}: {
  label: string
  items: Array<{ id: string; title: string; meta: string; to: string; kind: LinkEntityKind }>
  disabled: boolean
  onUnlink: (kind: LinkEntityKind, entityId: string, title: string) => void
}) {
  return (
    <Box>
      <Text fontSize="xs" fontWeight="700" letterSpacing="0.08em" textTransform="uppercase" color="fg.subtle" mb="2">
        {label}
      </Text>
      <VStack align="stretch" gap="1.5">
        {items.map((item) => (
          <Flex
            key={`${item.kind}:${item.id}`}
            align="center"
            gap="2.5"
            px="3"
            py="2"
            borderRadius="lg"
            borderWidth="1px"
            borderColor="border"
            bg="bg.subtle"
          >
            <RouterBox to={item.to} flex="1" minW="0" textDecoration="none">
              <Text fontSize="sm" fontWeight="600" color="fg" truncate className="ll-link-title">
                {item.title}
              </Text>
              <Text fontSize="xs" color="fg.subtle">
                {item.meta}
              </Text>
            </RouterBox>
            <IconButton
              aria-label={`Unlink from ${item.title}`}
              title="Unlink from this entry"
              size="xs"
              variant="ghost"
              color="fg.subtle"
              onClick={() => onUnlink(item.kind, item.id, item.title)}
              disabled={disabled}
            >
              <Unlink size={14} />
            </IconButton>
          </Flex>
        ))}
      </VStack>
    </Box>
  )
}

// ---------------------------------------------------------------------------
// Link picker
// ---------------------------------------------------------------------------

const LINK_KINDS: Array<{ kind: LinkEntityKind; label: string }> = [
  { kind: 'achievement', label: 'Achievement' },
  { kind: 'journal', label: 'Journal entry' },
  { kind: 'event', label: 'Timeline moment' },
]

function LinkPickerDialog({
  open,
  onOpenChange,
  asset,
  existing,
  onLinked,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  asset: MediaWithLinkCount
  existing: { achievement: Set<string>; journal: Set<string>; event: Set<string> }
  onLinked: () => Promise<void>
}) {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const [kind, setKind] = useState<LinkEntityKind>('achievement')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState('')

  const achievements = useAchievements({})
  const journals = useJournalEntries({})
  const events = useAllTimelineEvents()

  const options = useMemo(() => {
    if (kind === 'achievement') {
      return (achievements.data ?? [])
        .filter((item) => !existing.achievement.has(item.id))
        .map((item) => ({
          id: item.id,
          title: item.title,
          meta: formatDate(item.achievedOn, 'MMM d, yyyy'),
        }))
    }
    if (kind === 'journal') {
      return (journals.data ?? [])
        .filter((item) => !existing.journal.has(item.id))
        .map((item) => ({
          id: item.id,
          title: item.title,
          meta: formatDate(item.entryDate, 'MMM d, yyyy'),
        }))
    }
    return (events.data ?? [])
      .filter((item) => !existing.event.has(item.id))
      .map((item) => ({
        id: item.id,
        title: item.title,
        meta: `${item.eventKind === 'milestone' ? 'Milestone' : 'Life event'} · ${formatDate(item.eventDate, 'MMM d, yyyy')}`,
      }))
  }, [kind, achievements.data, journals.data, events.data, existing])

  const loading =
    kind === 'achievement'
      ? achievements.isLoading
      : kind === 'journal'
        ? journals.isLoading
        : events.isLoading

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return options
    return options.filter((item) => item.title.toLowerCase().includes(term) || item.meta.toLowerCase().includes(term))
  }, [options, search])

  // Keep the chosen entity valid when kind/search changes.
  useEffect(() => {
    if (selectedId && !filtered.some((item) => item.id === selectedId)) setSelectedId('')
  }, [filtered, selectedId])

  const linkMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('You need to be signed in.')
      const chosen = options.find((item) => item.id === selectedId)
      if (!chosen) throw new Error('Choose something to link to.')
      await linkMediaToEntity(kind, selectedId, asset.id, user.id)
      return chosen.title
    },
    onSuccess: async (linkedTitle) => {
      await onLinked()
      toast.success('Linked', `This file now appears on “${linkedTitle}”.`)
      onOpenChange(false)
    },
    onError: (err) => toast.error('Could not link this file', getErrorMessage(err)),
  })

  const currentKindLabel = LINK_KINDS.find((item) => item.kind === kind)?.label.toLowerCase() ?? 'entry'

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!linkMutation.isPending) {
          onOpenChange(next)
          if (next) {
            setSearch('')
            setSelectedId('')
          }
        }
      }}
      title="Link this file"
      description="Choose where this photo or document should appear. The entry keeps its own copy of the link, so removing it here won’t delete the file."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={linkMutation.isPending}>
            Cancel
          </Button>
          <Button
            colorPalette="teal"
            onClick={() => linkMutation.mutate()}
            loading={linkMutation.isPending}
            loadingText="Linking…"
            disabled={!online || !selectedId || linkMutation.isPending}
          >
            <Link2 size={15} /> Link file
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="4">
        <Flex gap="2" wrap="wrap" role="group" aria-label="Entry type">
          {LINK_KINDS.map((item) => (
            <Button
              key={item.kind}
              size="sm"
              variant={kind === item.kind ? 'solid' : 'outline'}
              colorPalette={kind === item.kind ? 'teal' : 'gray'}
              onClick={() => {
                setKind(item.kind)
                setSelectedId('')
                setSearch('')
              }}
              aria-pressed={kind === item.kind}
            >
              {item.label}
            </Button>
          ))}
        </Flex>

        {loading ? (
          <HStack justify="center" py="8" gap="2" color="fg.muted">
            <Spinner size="sm" color="teal.500" />
            <Text fontSize="sm">Loading…</Text>
          </HStack>
        ) : options.length === 0 ? (
          <EmptyState
            icon={LinkIcon}
            title="Nothing to link to yet"
            description={`Every ${currentKindLabel} is already linked to this file, or you haven’t created one yet.`}
            compact
          />
        ) : (
          <>
            {options.length > 6 ? (
              <Input
                placeholder={`Search ${currentKindLabel}s…`}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label={`Search ${currentKindLabel}s`}
              />
            ) : null}
            {filtered.length === 0 ? (
              <EmptyState
                icon={Search}
                title="No matches"
                description="Try a different search term."
                compact
              />
            ) : (
              <Field.Root>
                <Field.Label htmlFor="link-entity-select">Choose a {currentKindLabel}</Field.Label>
                <NativeSelect.Root>
                  <NativeSelect.Field
                    id="link-entity-select"
                    value={selectedId}
                    onChange={(event) => setSelectedId(event.target.value)}
                  >
                    <option value="">Select…</option>
                    {filtered.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} — {item.meta}
                      </option>
                    ))}
                  </NativeSelect.Field>
                  <NativeSelect.Indicator />
                </NativeSelect.Root>
              </Field.Root>
            )}
          </>
        )}

        {!online ? <InlineError>You’re offline. Reconnect to link this file.</InlineError> : null}
      </VStack>
    </AppDialog>
  )
}

