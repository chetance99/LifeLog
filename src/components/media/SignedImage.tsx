import type { CSSProperties, ReactNode } from 'react'
import { Box, Skeleton } from '@chakra-ui/react'
import { MEDIA_BUCKET } from '@/lib/env'
import { useSignedUrlMap } from '@/hooks/queries'

/**
 * Renders a private Storage object through a short-lived signed URL. URLs are
 * kept in memory only and never enter IndexedDB or the service-worker cache.
 */
export function SignedImage({
  path,
  alt,
  bucket = MEDIA_BUCKET,
  fit = 'cover',
  fallback = null,
  style,
}: {
  path: string | null | undefined
  alt: string
  bucket?: string
  fit?: 'cover' | 'contain'
  fallback?: ReactNode
  style?: CSSProperties
}) {
  const { urlMap, isLoading } = useSignedUrlMap(path ? [path] : [], bucket)

  if (!path) return <>{fallback}</>
  const url = urlMap[path]

  if (isLoading && !url) {
    return (
      <Skeleton
        w="100%"
        h="100%"
        minH="inherit"
        borderRadius="inherit"
        variant="shine"
        css={{ background: 'var(--chakra-colors-bg-muted)' }}
      />
    )
  }
  if (!url) return <>{fallback}</>

  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      style={{
        width: '100%',
        height: '100%',
        objectFit: fit,
        display: 'block',
        ...style,
      }}
    />
  )
}

export function ImagePlaceholder({
  children,
  gradient = 'linear-gradient(135deg, var(--chakra-colors-teal-100), var(--chakra-colors-orange-100))',
}: {
  children?: ReactNode
  gradient?: string
}) {
  return (
    <Box
      w="100%"
      h="100%"
      minH="inherit"
      display="flex"
      alignItems="center"
      justifyContent="center"
      color="teal.700"
      css={{ background: gradient }}
      _dark={{ color: 'teal.200' }}
    >
      {children}
    </Box>
  )
}
