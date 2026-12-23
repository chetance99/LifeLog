import {
  AVATAR_MAX_BYTES,
  AVATAR_MIME_TYPES,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MIME_TYPES,
  IMAGE_MAX_BYTES,
  IMAGE_MIME_TYPES,
} from './constants'
import { extensionOf, formatBytes } from './utils'

export type MediaKind = 'image' | 'document'

export interface FileValidation {
  ok: boolean
  kind?: MediaKind
  error?: string
}

export function kindForMime(mimeType: string): MediaKind | null {
  if (IMAGE_MIME_TYPES.includes(mimeType)) return 'image'
  if (DOCUMENT_MIME_TYPES.includes(mimeType)) return 'document'
  return null
}

/** Client-side validation mirrors the private bucket's MIME restrictions. */
export function validateMediaFile(file: Pick<File, 'name' | 'type' | 'size'>): FileValidation {
  const kind = kindForMime(file.type)
  if (!kind) {
    const ext = extensionOf(file.name)
    if (['heic', 'heif'].includes(ext)) {
      return { ok: false, error: `${file.name}: HEIC photos are not supported. Export it as JPEG or PNG first.` }
    }
    if (['zip', 'exe', 'js', 'html', 'svg'].includes(ext)) {
      return { ok: false, error: `${file.name}: this file type is not supported.` }
    }
    return { ok: false, error: `${file.name}: unsupported file type.` }
  }
  if (file.size <= 0) return { ok: false, error: `${file.name}: the file is empty.` }
  const max = kind === 'image' ? IMAGE_MAX_BYTES : DOCUMENT_MAX_BYTES
  if (file.size > max) {
    return {
      ok: false,
      error: `${file.name} is ${formatBytes(file.size)}. ${kind === 'image' ? 'Photos' : 'Documents'} must be under ${formatBytes(max)}.`,
    }
  }
  return { ok: true, kind }
}

export function validateAvatarFile(file: Pick<File, 'name' | 'type' | 'size'>): string | null {
  if (!AVATAR_MIME_TYPES.includes(file.type)) return 'Choose a JPEG, PNG or WebP image.'
  if (file.size > AVATAR_MAX_BYTES) return 'Profile photos must be under 2 MB.'
  return null
}

export function readImageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  if (!IMAGE_MIME_TYPES.includes(file.type)) return Promise.resolve(null)
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight })
      URL.revokeObjectURL(url)
    }
    img.onerror = () => {
      resolve(null)
      URL.revokeObjectURL(url)
    }
    img.src = url
  })
}
