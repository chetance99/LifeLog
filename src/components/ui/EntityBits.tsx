import { Box, HStack, Text } from '@chakra-ui/react'
import { resolveIcon } from '@/lib/constants'
import type { Category } from '@/types/domain'

export function hexAlpha(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '')
  if (normalized.length !== 6) return hex
  const r = parseInt(normalized.slice(0, 2), 16)
  const g = parseInt(normalized.slice(2, 4), 16)
  const b = parseInt(normalized.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function EntityIcon({
  icon,
  color,
  size = 'md',
}: {
  icon: string
  color: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const Icon = resolveIcon(icon)
  const box = size === 'sm' ? '7' : size === 'lg' ? '12' : '9'
  const px = size === 'sm' ? 14 : size === 'lg' ? 22 : 17
  return (
    <Box
      w={box}
      h={box}
      flexShrink={0}
      borderRadius={size === 'lg' ? 'xl' : 'lg'}
      display="flex"
      alignItems="center"
      justifyContent="center"
      style={{ backgroundColor: hexAlpha(color, 0.14), color }}
    >
      <Icon size={px} strokeWidth={1.9} aria-hidden="true" />
    </Box>
  )
}

export function CategoryChip({
  category,
  showIcon = true,
  size = 'sm',
}: {
  category: Pick<Category, 'name' | 'color' | 'icon'>
  showIcon?: boolean
  size?: 'sm' | 'md'
}) {
  const Icon = resolveIcon(category.icon)
  return (
    <HStack
      as="span"
      display="inline-flex"
      gap="1.5"
      px={size === 'sm' ? '2.5' : '3'}
      py="0.5"
      borderRadius="full"
      borderWidth="1px"
      fontSize={size === 'sm' ? 'xs' : 'sm'}
      fontWeight="500"
      color="fg.muted"
      bg="bg.panel"
      whiteSpace="nowrap"
      style={{ borderColor: hexAlpha(category.color, 0.35) }}
    >
      {showIcon ? (
        <Box as="span" display="inline-flex" style={{ color: category.color }} aria-hidden="true">
          <Icon size={13} strokeWidth={2} />
        </Box>
      ) : null}
      {category.name}
    </HStack>
  )
}

/** A circle of initials or a signed avatar image. */
export function InitialsAvatar({
  name,
  size = 'md',
}: {
  name: string
  size?: 'sm' | 'md' | 'lg'
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
  const px = size === 'sm' ? 7 : size === 'lg' ? 14 : 9
  return (
    <Box
      w={px}
      h={px}
      borderRadius="full"
      bg="teal.700"
      color="white"
      display="flex"
      alignItems="center"
      justifyContent="center"
      fontSize={size === 'sm' ? 'xs' : size === 'lg' ? 'lg' : 'sm'}
      fontWeight="600"
      flexShrink={0}
      letterSpacing="0.02em"
    >
      {initials || 'L'}
    </Box>
  )
}

export function MetaText({ children }: { children: React.ReactNode }) {
  return (
    <Text as="span" fontSize="sm" color="fg.muted">
      {children}
    </Text>
  )
}
