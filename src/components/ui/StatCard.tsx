import type { ReactNode } from 'react'
import { Box, Flex, Text } from '@chakra-ui/react'
import type { LucideIcon } from 'lucide-react'
import { RouterBox, Surface } from './primitives'

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'teal',
  to,
}: {
  icon: LucideIcon
  label: string
  value: string | number
  hint?: string
  tone?: 'teal' | 'amber' | 'rose' | 'blue'
  to?: string
}) {
  const tones: Record<string, { bg: string; fg: string }> = {
    teal: { bg: 'teal.subtle', fg: 'teal.fg' },
    amber: { bg: 'orange.subtle', fg: 'orange.fg' },
    rose: { bg: 'pink.subtle', fg: 'pink.fg' },
    blue: { bg: 'blue.subtle', fg: 'blue.fg' },
  }
  const palette = tones[tone] ?? tones.teal
  const content = (
    <Surface p="5" h="100%" className={to ? 'll-lift' : undefined} css={to ? { textDecoration: 'none' } : undefined}>
      <Flex align="flex-start" justify="space-between" gap="3" mb="3">
        <Text fontSize="sm" color="fg.muted" fontWeight="500">
          {label}
        </Text>
        <Box
          w="9"
          h="9"
          borderRadius="lg"
          bg={palette.bg}
          color={palette.fg}
          display="flex"
          alignItems="center"
          justifyContent="center"
          flexShrink={0}
        >
          <Icon size={17} aria-hidden="true" />
        </Box>
      </Flex>
      <Text
        fontFamily="heading"
        fontSize="2.5rem"
        fontWeight="500"
        lineHeight="1"
        letterSpacing="-0.02em"
        color="fg"
        fontVariantNumeric="tabular-nums"
      >
        {value}
      </Text>
      {hint ? (
        <Text fontSize="xs" color="fg.subtle" mt="2">
          {hint}
        </Text>
      ) : null}
    </Surface>
  )
  return to ? (
    <RouterBox to={to} display="block" h="100%">
      {content}
    </RouterBox>
  ) : (
    content
  )
}

export function DashboardSectionEmpty({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <Flex direction="column" align="flex-start" gap="2" py="6" px="1">
      <Box color="fg.subtle">
        <Icon size={22} aria-hidden="true" />
      </Box>
      <Text fontWeight="600" fontSize="sm" color="fg">
        {title}
      </Text>
      <Text fontSize="sm" color="fg.muted" lineHeight="1.6">
        {description}
      </Text>
      {action}
    </Flex>
  )
}
