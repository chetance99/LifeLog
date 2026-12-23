import { describe, expect, it } from 'vitest'
import { AVATAR_MAX_BYTES, DOCUMENT_MAX_BYTES, IMAGE_MAX_BYTES } from './constants'
import { kindForMime, validateAvatarFile, validateMediaFile } from './media-validation'

function fakeFile(name: string, type: string, size: number) {
  return { name, type, size }
}

describe('kindForMime', () => {
  it('recognises supported image and document types', () => {
    expect(kindForMime('image/jpeg')).toBe('image')
    expect(kindForMime('image/avif')).toBe('image')
    expect(kindForMime('application/pdf')).toBe('document')
    expect(kindForMime('text/plain')).toBe('document')
  })

  it('rejects unknown and unsafe types', () => {
    expect(kindForMime('image/svg+xml')).toBeNull()
    expect(kindForMime('application/zip')).toBeNull()
    expect(kindForMime('text/html')).toBeNull()
  })
})

describe('validateMediaFile', () => {
  it('accepts supported files within their limits', () => {
    expect(validateMediaFile(fakeFile('photo.jpg', 'image/jpeg', 1024))).toEqual({ ok: true, kind: 'image' })
    expect(validateMediaFile(fakeFile('scan.pdf', 'application/pdf', 1024))).toEqual({ ok: true, kind: 'document' })
    expect(validateMediaFile(fakeFile('exact.png', 'image/png', IMAGE_MAX_BYTES))).toEqual({ ok: true, kind: 'image' })
    expect(validateMediaFile(fakeFile('big.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', DOCUMENT_MAX_BYTES))).toEqual({
      ok: true,
      kind: 'document',
    })
  })

  it('rejects photos over the image limit and documents over the document limit', () => {
    const bigImage = validateMediaFile(fakeFile('huge.jpg', 'image/jpeg', IMAGE_MAX_BYTES + 1))
    expect(bigImage.ok).toBe(false)
    expect(bigImage.error).toContain('huge.jpg')
    expect(bigImage.error).toContain('Photos must be under 8.0 MB')

    const bigDoc = validateMediaFile(fakeFile('report.pdf', 'application/pdf', DOCUMENT_MAX_BYTES + 1))
    expect(bigDoc.ok).toBe(false)
    expect(bigDoc.error).toContain('Documents must be under 20.0 MB')
  })

  it('rejects empty files', () => {
    const result = validateMediaFile(fakeFile('empty.txt', 'text/plain', 0))
    expect(result.ok).toBe(false)
    expect(result.error).toContain('empty')
  })

  it('gives a helpful message for HEIC photos and blocks unsafe extensions', () => {
    const heic = validateMediaFile(fakeFile('IMG_0001.HEIC', 'image/heic', 1000))
    expect(heic.ok).toBe(false)
    expect(heic.error).toContain('HEIC')

    for (const name of ['script.js', 'page.html', 'vector.svg', 'archive.zip', 'app.exe']) {
      const result = validateMediaFile(fakeFile(name, 'application/octet-stream', 100))
      expect(result.ok).toBe(false)
    }
  })

  it('rejects unsupported types', () => {
    const result = validateMediaFile(fakeFile('sound.mp3', 'audio/mpeg', 1000))
    expect(result.ok).toBe(false)
    expect(result.error).toContain('unsupported file type')
  })
})

describe('validateAvatarFile', () => {
  it('accepts JPEG, PNG and WebP under 2 MB', () => {
    expect(validateAvatarFile(fakeFile('a.jpg', 'image/jpeg', 1024))).toBeNull()
    expect(validateAvatarFile(fakeFile('a.png', 'image/png', AVATAR_MAX_BYTES))).toBeNull()
    expect(validateAvatarFile(fakeFile('a.webp', 'image/webp', 2048))).toBeNull()
  })

  it('rejects other formats and oversized images', () => {
    expect(validateAvatarFile(fakeFile('a.gif', 'image/gif', 1024))).toContain('JPEG, PNG or WebP')
    expect(validateAvatarFile(fakeFile('a.jpg', 'image/jpeg', AVATAR_MAX_BYTES + 1))).toContain('2 MB')
  })
})
