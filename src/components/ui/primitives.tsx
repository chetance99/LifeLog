import { forwardRef, type ReactNode } from 'react'
import {
  Box,
  Button,
  Circle,
  Dialog,
  Flex,
  Heading,
  HStack,
  Portal,
  Spinner,
  Text,
  VStack,
  type BoxProps,
  type FlexProps,
} from '@chakra-ui/react'
import { Link as RouterLink, type LinkProps } from 'react-router-dom'
import { CircleAlert, RefreshCw, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export function Surface({ children, ...props }: BoxProps & { children?: ReactNode }) {
  return (
    <Box
      bg="bg.panel"
      borderWidth="1px"
      borderColor="border"
      borderRadius="2xl"
      boxShadow="card"
      {...props}
    >
      {children}
    </Box>
  )
}

/**
 * Chakra's polymorphic `as` prop loses the target component's props in
 * TypeScript, so these tiny wrappers give us fully typed internal links
 * (`to`, `replace`, `state`, `onClick`, …) that still receive Chakra styles.
 */
type RouterLinkStyleProps = Omit<BoxProps, 'as' | 'children' | 'onClick'> &
  Omit<LinkProps, 'color' | 'children' | 'onClick'> & {
    children?: ReactNode
    onClick?: LinkProps['onClick']
  }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const PolymorphicBox = Box as unknown as React.ForwardRefExoticComponent<any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const PolymorphicFlex = Flex as unknown as React.ForwardRefExoticComponent<any>

export const RouterBox = forwardRef<HTMLAnchorElement, RouterLinkStyleProps>(function RouterBox(props, ref) {
  return <PolymorphicBox ref={ref} as={RouterLink} {...props} />
})

export function RouterFlex({ children, ...props }: RouterLinkStyleProps & FlexProps) {
  return (
    <PolymorphicFlex as={RouterLink} {...props}>
      {children}
    </PolymorphicFlex>
  )
}

export function RouterSurface({ children, ...props }: RouterLinkStyleProps) {
  return (
    <RouterBox
      bg="bg.panel"
      borderWidth="1px"
      borderColor="border"
      borderRadius="2xl"
      boxShadow="card"
      {...props}
    >
      {children}
    </RouterBox>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <Flex
      as="header"
      direction={{ base: 'column', md: 'row' }}
      align={{ base: 'flex-start', md: 'flex-end' }}
      justify="space-between"
      gap={{ base: '4', md: '6' }}
      mb={{ base: '6', md: '8' }}
    >
      <VStack align="flex-start" gap="1.5" maxW="720px">
        {eyebrow ? (
          <Text
            fontSize="xs"
            fontWeight="600"
            letterSpacing="0.12em"
            textTransform="uppercase"
            color="fg.subtle"
          >
            {eyebrow}
          </Text>
        ) : null}
        <Heading
          as="h1"
          fontFamily="heading"
          fontWeight="500"
          fontSize={{ base: '2.4rem', md: '3rem' }}
          lineHeight="1.05"
          letterSpacing="-0.025em"
          color="fg"
        >
          {title}
        </Heading>
        {description ? (
          <Text color="fg.muted" fontSize={{ base: 'md', md: 'lg' }} lineHeight="1.6" maxW="620px">
            {description}
          </Text>
        ) : null}
      </VStack>
      {actions ? (
        <Flex gap="2.5" wrap="wrap" flexShrink={0} w={{ base: '100%', md: 'auto' }}>
          {actions}
        </Flex>
      ) : null}
    </Flex>
  )
}

export function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <Flex align="flex-end" justify="space-between" gap="4" mb="4">
      <Box>
        <Heading
          as="h2"
          fontFamily="heading"
          fontWeight="500"
          fontSize="1.5rem"
          letterSpacing="-0.015em"
          lineHeight="1.2"
        >
          {title}
        </Heading>
        {subtitle ? (
          <Text color="fg.muted" fontSize="sm" mt="1">
            {subtitle}
          </Text>
        ) : null}
      </Box>
      {action}
    </Flex>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <VStack
      align="center"
      textAlign="center"
      gap="3"
      py={compact ? '8' : { base: '12', md: '16' }}
      px="6"
      borderWidth="1px"
      borderStyle="dashed"
      borderColor="border"
      borderRadius="2xl"
      bg="bg.subtle"
    >
      <Circle size="12" bg="teal.subtle" color="teal.fg">
        <Icon size={22} aria-hidden="true" />
      </Circle>
      <VStack gap="1" maxW="420px">
        <Text fontWeight="600" fontSize="lg" color="fg">
          {title}
        </Text>
        <Text color="fg.muted" fontSize="sm" lineHeight="1.6">
          {description}
        </Text>
      </VStack>
      {action ? <Box mt="2">{action}</Box> : null}
    </VStack>
  )
}

export function ErrorState({
  title = 'We could not load this',
  description,
  onRetry,
}: {
  title?: string
  description?: string
  onRetry?: () => void
}) {
  return (
    <VStack
      align="center"
      textAlign="center"
      gap="3"
      py={{ base: '10', md: '14' }}
      px="6"
      borderWidth="1px"
      borderColor="border"
      borderRadius="2xl"
      bg="bg.panel"
    >
      <Circle size="11" bg="bg.error" color="fg.error">
        <CircleAlert size={20} aria-hidden="true" />
      </Circle>
      <VStack gap="1" maxW="460px">
        <Text fontWeight="600">{title}</Text>
        <Text color="fg.muted" fontSize="sm">
          {description ?? 'Something went wrong. Check your connection and try again.'}
        </Text>
      </VStack>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw size={14} /> Try again
        </Button>
      ) : null}
    </VStack>
  )
}

export function InlineError({ children }: { children: ReactNode }) {
  return (
    <Box
      role="alert"
      bg="bg.error"
      color="fg.error"
      borderWidth="1px"
      borderColor="border.error"
      borderRadius="lg"
      px="3.5"
      py="2.5"
      fontSize="sm"
      lineHeight="1.5"
    >
      {children}
    </Box>
  )
}

export function LoadingState({ label = 'Gathering your story…' }: { label?: string }) {
  return (
    <VStack align="center" justify="center" gap="3" py={{ base: '16', md: '24' }} color="fg.muted">
      <Spinner size="md" color="teal.500" borderWidth="2px" />
      <Text fontSize="sm">{label}</Text>
    </VStack>
  )
}

export function PageSkeleton() {
  return (
    <VStack align="stretch" gap="6" aria-label="Loading page" role="status">
      <VStack align="flex-start" gap="3">
        <Box h="14px" w="90px" bg="bg.muted" borderRadius="full" className="ll-pulse" />
        <Box h="42px" w={{ base: '75%', md: '340px' }} bg="bg.muted" borderRadius="lg" className="ll-pulse" />
        <Box h="18px" w={{ base: '100%', md: '480px' }} bg="bg.subtle" borderRadius="md" className="ll-pulse" />
      </VStack>
      <Box
        display="grid"
        gridTemplateColumns={{ base: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }}
        gap="4"
      >
        {[0, 1, 2, 3].map((i) => (
          <Box key={i} h="118px" bg="bg.panel" borderWidth="1px" borderColor="border" borderRadius="2xl" className="ll-pulse" />
        ))}
      </Box>
      <Box h="260px" bg="bg.panel" borderWidth="1px" borderColor="border" borderRadius="2xl" className="ll-pulse" />
    </VStack>
  )
}

export function Pill({
  children,
  bg = 'bg.muted',
  color = 'fg.muted',
  borderColor = 'transparent',
  ...rest
}: {
  children: ReactNode
  bg?: string
  color?: string
  borderColor?: string
} & Omit<BoxProps, 'bg' | 'color' | 'borderColor' | 'children'>) {
  return (
    <Box
      as="span"
      {...rest}
      display="inline-flex"
      alignItems="center"
      gap="1.5"
      px="2.5"
      py="0.5"
      borderRadius="full"
      bg={bg}
      color={color}
      borderWidth="1px"
      borderColor={borderColor}
      fontSize="xs"
      fontWeight="500"
      lineHeight="1.5"
      whiteSpace="nowrap"
    >
      {children}
    </Box>
  )
}

export interface AppDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'cover' | 'full'
  hideCloseButton?: boolean
}

export function AppDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
  hideCloseButton = false,
}: AppDialogProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => onOpenChange(details.open)}
      size={size}
      placement="center"
      scrollBehavior="inside"
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.500" backdropFilter="blur(4px)" />
        <Dialog.Positioner p={{ base: '3', md: '6' }}>
          <Dialog.Content
            bg="bg.panel"
            borderWidth="1px"
            borderColor="border"
            borderRadius={{ base: '2xl', md: '3xl' }}
            boxShadow="lift"
            overflow="hidden"
            maxH={{ base: 'calc(100dvh - 1.5rem)', md: 'calc(100dvh - 3rem)' }}
          >
            <Dialog.Header px={{ base: '5', md: '6' }} pt={{ base: '5', md: '6' }} pb="3" alignItems="flex-start">
              <VStack align="flex-start" gap="1" flex="1" minW="0">
                <Dialog.Title
                  fontFamily="heading"
                  fontWeight="500"
                  fontSize={{ base: '1.5rem', md: '1.75rem' }}
                  letterSpacing="-0.015em"
                  lineHeight="1.2"
                  color="fg"
                >
                  {title}
                </Dialog.Title>
                {description ? (
                  <Dialog.Description color="fg.muted" fontSize="sm" lineHeight="1.55">
                    {description}
                  </Dialog.Description>
                ) : null}
              </VStack>
              {!hideCloseButton ? (
                <Dialog.CloseTrigger asChild>
                  <Button variant="ghost" size="sm" px="2" color="fg.muted" aria-label="Close dialog">
                    <X size={18} />
                  </Button>
                </Dialog.CloseTrigger>
              ) : null}
            </Dialog.Header>
            <Dialog.Body px={{ base: '5', md: '6' }} py="4">
              {children}
            </Dialog.Body>
            {footer ? (
              <Dialog.Footer
                px={{ base: '5', md: '6' }}
                py="4"
                borderTopWidth="1px"
                borderColor="border.muted"
                gap="2.5"
                flexWrap="wrap"
                bg="bg.subtle"
              >
                {footer}
              </Dialog.Footer>
            ) : null}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  loading = false,
  destructive = true,
  onConfirm,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  loading?: boolean
  destructive?: boolean
  onConfirm: () => void
  children?: ReactNode
}) {
  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!loading) onOpenChange(next)
      }}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            colorPalette={destructive ? 'red' : 'teal'}
            onClick={onConfirm}
            loading={loading}
            loadingText="Working…"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </AppDialog>
  )
}

export function MutedDot() {
  return <Box as="span" color="fg.subtle" aria-hidden="true">·</Box>
}

export function KeyHint({ children }: { children: ReactNode }) {
  return (
    <HStack gap="1" color="fg.subtle" fontSize="xs">
      {children}
    </HStack>
  )
}
