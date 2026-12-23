import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AspectRatio,
  Box,
  Button,
  Flex,
  HStack,
  Image,
  Input,
  SimpleGrid,
  Spinner,
  Text,
  VStack,
} from '@chakra-ui/react'
import { FileText, FolderOpen, ImagePlus, Star, Upload, X } from 'lucide-react'
import { IMAGE_ACCEPT, MEDIA_ACCEPT } from '@/lib/constants'
import { formatBytes } from '@/lib/utils'
import { validateMediaFile, kindForMime, type MediaKind } from '@/lib/media-validation'
import type { MediaAsset } from '@/types/domain'
import { SignedImage } from './SignedImage'
import { useVaultMedia } from '@/hooks/queries'
import { useDebouncedValue, useOnlineStatus } from '@/hooks/useUtility'
import { AppDialog, EmptyState } from '@/components/ui/primitives'
import { toast } from '@/components/ui/toaster'

interface NewFilePreview {
  file: File
  url: string
  kind: MediaKind
}

export interface MediaPickerFieldProps {
  existing: MediaAsset[]
  onExistingChange: (media: MediaAsset[]) => void
  newFiles: File[]
  onNewFilesChange: (files: File[]) => void
  coverMediaId: string | null
  onCoverChange: (id: string | null) => void
  allowDocuments?: boolean
  maxFiles?: number
  label?: string
  hint?: string
}

export function MediaPickerField({
  existing,
  onExistingChange,
  newFiles,
  onNewFilesChange,
  coverMediaId,
  onCoverChange,
  allowDocuments = true,
  maxFiles = 12,
  label,
  hint,
}: MediaPickerFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [lightbox, setLightbox] = useState<{ url?: string; path?: string; name: string; isImage: boolean } | null>(null)
  const online = useOnlineStatus()

  const previews = useMemo<NewFilePreview[]>(
    () =>
      newFiles.map((file) => ({
        file,
        url: URL.createObjectURL(file),
        kind: kindForMime(file.type) ?? 'document',
      })),
    [newFiles],
  )

  useEffect(() => {
    return () => {
      for (const preview of previews) URL.revokeObjectURL(preview.url)
    }
  }, [previews])

  const totalCount = existing.length + newFiles.length

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list)
    const accepted: File[] = []
    const remaining = maxFiles - totalCount
    if (remaining <= 0) {
      toast.info('Attachment limit reached', `You can attach up to ${maxFiles} files to one entry.`)
      return
    }
    for (const file of incoming.slice(0, remaining)) {
      const check = validateMediaFile(file)
      if (!check.ok) {
        toast.error('File not added', check.error)
        continue
      }
      if (!allowDocuments && check.kind === 'document') {
        toast.error('Photos only', `${file.name} is a document. Photos are accepted here.`)
        continue
      }
      const duplicate = newFiles.some(
        (f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified,
      )
      if (!duplicate) accepted.push(file)
    }
    if (accepted.length > 0) onNewFilesChange([...newFiles, ...accepted])
  }

  function removeExisting(asset: MediaAsset) {
    const next = existing.filter((item) => item.id !== asset.id)
    onExistingChange(next)
    if (coverMediaId === asset.id) {
      const nextImage = next.find((item) => item.kind === 'image')
      onCoverChange(nextImage?.id ?? null)
    }
  }

  function removeNewFile(index: number) {
    onNewFilesChange(newFiles.filter((_, i) => i !== index))
  }

  function openLightboxExisting(asset: MediaAsset) {
    setLightbox({
      path: asset.storagePath,
      name: asset.fileName,
      isImage: asset.kind === 'image',
    })
  }

  return (
    <VStack align="stretch" gap="3">
      <Flex justify="space-between" align="center" gap="3" wrap="wrap">
        <Box>
          {label ? (
            <Text fontSize="sm" fontWeight="600" color="fg">
              {label}
            </Text>
          ) : null}
          <Text fontSize="xs" color="fg.muted">
            {hint ?? 'JPEG, PNG, WebP, GIF or AVIF up to 8 MB. PDF, Office and text documents up to 20 MB.'}
          </Text>
        </Box>
        <HStack gap="2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => setPickerOpen(true)}
            disabled={totalCount >= maxFiles}
          >
            <FolderOpen size={14} /> Choose from Vault
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => inputRef.current?.click()}
            disabled={totalCount >= maxFiles}
          >
            <Upload size={14} /> Add files
          </Button>
        </HStack>
      </Flex>

      <Input
        ref={inputRef}
        type="file"
        multiple
        accept={allowDocuments ? MEDIA_ACCEPT : IMAGE_ACCEPT}
        display="none"
        onChange={(event) => {
          if (event.target.files) addFiles(event.target.files)
          event.target.value = ''
        }}
        aria-label="Choose files to attach"
      />

      <Box
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          if (event.dataTransfer.files.length > 0) addFiles(event.dataTransfer.files)
        }}
        borderWidth="1px"
        borderStyle="dashed"
        borderColor={dragging ? 'teal.500' : 'border.emphasized'}
        bg={dragging ? 'teal.subtle' : 'bg.subtle'}
        borderRadius="xl"
        p="4"
        transition="background 150ms ease, border-color 150ms ease"
      >
        {totalCount === 0 ? (
          <VStack gap="1.5" py="3" textAlign="center">
            <ImagePlus size={22} color="var(--chakra-colors-fg-subtle)" aria-hidden="true" />
            <Text fontSize="sm" color="fg.muted">
              Drag files here, or use the buttons above.
            </Text>
            {!online ? (
              <Text fontSize="xs" color="fg.warning">
                You’re offline. Files stay in this draft and upload when you save online.
              </Text>
            ) : null}
          </VStack>
        ) : (
          <SimpleGrid columns={{ base: 2, sm: 3, md: 4 }} gap="3">
            {existing.map((asset) => {
              const isCover = asset.id === coverMediaId
              return (
                <Box key={asset.id} position="relative" className="group">
                  <AspectRatio ratio={4 / 3}>
                    <Box
                      borderRadius="lg"
                      overflow="hidden"
                      bg="bg.muted"
                      borderWidth={isCover ? '2px' : '1px'}
                      borderColor={isCover ? 'teal.500' : 'border'}
                      cursor={asset.kind === 'image' ? 'zoom-in' : 'default'}
                      onClick={() => openLightboxExisting(asset)}
                    >
                      {asset.kind === 'image' ? (
                        <SignedImage path={asset.storagePath} alt={asset.caption || asset.fileName} />
                      ) : (
                        <VStack justify="center" gap="1" color="fg.muted" px="2" textAlign="center">
                          <FileText size={22} aria-hidden="true" />
                          <Text fontSize="xs" lineClamp={2} wordBreak="break-all">
                            {asset.fileName}
                          </Text>
                        </VStack>
                      )}
                    </Box>
                  </AspectRatio>
                  <Button
                    type="button"
                    size="2xs"
                    variant="solid"
                    colorPalette="gray"
                    position="absolute"
                    top="1.5"
                    right="1.5"
                    borderRadius="full"
                    px="1.5"
                    minW="6"
                    h="6"
                    onClick={(event) => {
                      event.stopPropagation()
                      removeExisting(asset)
                    }}
                    aria-label={`Remove ${asset.fileName}`}
                  >
                    <X size={12} />
                  </Button>
                  {asset.kind === 'image' ? (
                    <Button
                      type="button"
                      size="2xs"
                      variant={isCover ? 'solid' : 'surface'}
                      colorPalette={isCover ? 'teal' : 'gray'}
                      position="absolute"
                      bottom="1.5"
                      left="1.5"
                      borderRadius="full"
                      onClick={(event) => {
                        event.stopPropagation()
                        onCoverChange(asset.id)
                      }}
                    >
                      <Star size={11} fill={isCover ? 'currentColor' : 'none'} />
                      {isCover ? 'Cover' : 'Make cover'}
                    </Button>
                  ) : null}
                  <Text fontSize="2xs" color="fg.subtle" mt="1" truncate title={asset.fileName}>
                    {asset.fileName} · {formatBytes(asset.sizeBytes)}
                  </Text>
                </Box>
              )
            })}

            {newFiles.map((file, index) => (
              <Box key={`${file.name}-${file.size}-${file.lastModified}-${index}`} position="relative">
                <AspectRatio ratio={4 / 3}>
                  <Box
                    borderRadius="lg"
                    overflow="hidden"
                    bg="bg.muted"
                    borderWidth="1px"
                    borderColor="border"
                    borderStyle="dashed"
                    cursor={previews[index]?.kind === 'image' ? 'zoom-in' : 'default'}
                    onClick={() =>
                      previews[index] &&
                      setLightbox({
                        url: previews[index].url,
                        name: file.name,
                        isImage: previews[index].kind === 'image',
                      })
                    }
                  >
                    {previews[index]?.kind === 'image' ? (
                      <Image src={previews[index].url} alt={file.name} objectFit="cover" w="100%" h="100%" />
                    ) : (
                      <VStack justify="center" gap="1" color="fg.muted" px="2" textAlign="center">
                        <FileText size={22} aria-hidden="true" />
                        <Text fontSize="xs" lineClamp={2} wordBreak="break-all">
                          {file.name}
                        </Text>
                      </VStack>
                    )}
                  </Box>
                </AspectRatio>
                <Button
                  type="button"
                  size="2xs"
                  variant="solid"
                  colorPalette="gray"
                  position="absolute"
                  top="1.5"
                  right="1.5"
                  borderRadius="full"
                  px="1.5"
                  minW="6"
                  h="6"
                  onClick={() => removeNewFile(index)}
                  aria-label={`Remove ${file.name}`}
                >
                  <X size={12} />
                </Button>
                <Text fontSize="2xs" color="fg.subtle" mt="1" truncate title={file.name}>
                  {file.name} · new · {formatBytes(file.size)}
                </Text>
              </Box>
            ))}
          </SimpleGrid>
        )}
      </Box>

      {existing.length + newFiles.length > 0 ? (
        <Text fontSize="xs" color="fg.subtle">
          New files upload when you save. Choose a cover from your existing photos; if none is chosen, the first new photo is used.
        </Text>
      ) : null}

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        allowDocuments={allowDocuments}
        alreadySelectedIds={existing.map((item) => item.id)}
        onConfirm={(selected) => {
          onExistingChange([...existing, ...selected])
          if (!coverMediaId) {
            const firstImage = [...existing, ...selected].find((item) => item.kind === 'image')
            if (firstImage) onCoverChange(firstImage.id)
          }
          setPickerOpen(false)
        }}
      />

      <AppDialog
        open={Boolean(lightbox)}
        onOpenChange={(open) => !open && setLightbox(null)}
        title={lightbox?.name ?? 'Attachment'}
        size="xl"
      >
        {lightbox ? (
          lightbox.isImage ? (
            <Box borderRadius="xl" overflow="hidden" bg="bg.subtle" maxH="72vh">
              {lightbox.url ? (
                <Image src={lightbox.url} alt={lightbox.name} maxH="72vh" mx="auto" objectFit="contain" />
              ) : (
                <AspectRatio ratio={16 / 10}>
                  <SignedImage path={lightbox.path} alt={lightbox.name} fit="contain" />
                </AspectRatio>
              )}
            </Box>
          ) : (
            <HStack gap="3" p="4" bg="bg.subtle" borderRadius="xl">
              <FileText size={22} aria-hidden="true" />
              <Text fontSize="sm" color="fg.muted">
                Documents can be opened from the saved entry’s detail page.
              </Text>
            </HStack>
          )
        ) : null}
      </AppDialog>
    </VStack>
  )
}

function MediaPickerDialog({
  open,
  onOpenChange,
  allowDocuments,
  alreadySelectedIds,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  allowDocuments: boolean
  alreadySelectedIds: string[]
  onConfirm: (selected: MediaAsset[]) => void
}) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Record<string, MediaAsset>>({})
  const debouncedSearch = useDebouncedValue(search, 250)
  const { data, isLoading, isError, refetch } = useVaultMedia({
    search: debouncedSearch,
    kind: allowDocuments ? 'all' : 'image',
  })

  useEffect(() => {
    if (open) setSelected({})
  }, [open])

  const already = new Set(alreadySelectedIds)
  const items = data ?? []
  const selectedCount = Object.keys(selected).length

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Choose from your Vault"
      description="Pick existing photos or documents without uploading them again."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            colorPalette="teal"
            disabled={selectedCount === 0}
            onClick={() => onConfirm(Object.values(selected))}
          >
            Add {selectedCount > 0 ? `${selectedCount} ` : ''}selected
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="4">
        <Input
          placeholder="Search by file name or caption…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search your Vault"
        />
        {isLoading ? (
          <Flex justify="center" py="10">
            <Spinner color="teal.500" />
          </Flex>
        ) : isError ? (
          <EmptyState
            icon={ImagePlus}
            title="Could not open your Vault"
            description="Check your connection and try again."
            action={
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                Try again
              </Button>
            }
            compact
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={ImagePlus}
            title={search ? 'No matching files' : 'Your Vault is empty'}
            description={
              search
                ? 'Try a different search term.'
                : 'Upload photos or documents on the Memory Vault page, then attach them here.'
            }
            compact
          />
        ) : (
          <SimpleGrid columns={{ base: 2, sm: 3 }} gap="3" maxH="50vh" overflowY="auto" pr="1">
            {items.map((item) => {
              const isSelected = Boolean(selected[item.id])
              const isAlready = already.has(item.id)
              return (
                <Box
                  key={item.id}
                  as="button"
                  textAlign="left"
                  borderRadius="xl"
                  overflow="hidden"
                  borderWidth="2px"
                  borderColor={isSelected ? 'teal.500' : 'border'}
                  bg="bg.subtle"
                  opacity={isAlready ? 0.5 : 1}
                  cursor={isAlready ? 'not-allowed' : 'pointer'}
                  aria-disabled={isAlready || undefined}
                  onClick={() => {
                    if (isAlready) return
                    setSelected((prev) => {
                      const next = { ...prev }
                      if (next[item.id]) delete next[item.id]
                      else next[item.id] = item
                      return next
                    })
                  }}
                  aria-pressed={isSelected}
                >
                  <AspectRatio ratio={4 / 3}>
                    <Box>
                      {item.kind === 'image' ? (
                        <SignedImage path={item.storagePath} alt={item.caption || item.fileName} />
                      ) : (
                        <VStack justify="center" color="fg.muted" gap="1" p="2">
                          <FileText size={22} aria-hidden="true" />
                          <Text fontSize="xs" lineClamp={2} textAlign="center">
                            {item.fileName}
                          </Text>
                        </VStack>
                      )}
                    </Box>
                  </AspectRatio>
                  <Box px="2.5" py="2">
                    <Text fontSize="xs" fontWeight="500" truncate>
                      {isAlready ? 'Already attached' : item.caption || item.fileName}
                    </Text>
                  </Box>
                </Box>
              )
            })}
          </SimpleGrid>
        )}
      </VStack>
    </AppDialog>
  )
}
