import { useEffect } from 'react'
import { Box, HStack, IconButton, Text, VStack } from '@chakra-ui/react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { create } from 'zustand'

export type ToastType = 'success' | 'error' | 'info'

interface ToastItem {
  id: string
  type: ToastType
  title: string
  description?: string
  duration: number
}

interface ToastStore {
  toasts: ToastItem[]
  push: (toast: Omit<ToastItem, 'id' | 'duration'> & { duration?: number }) => string
  dismiss: (id: string) => void
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = crypto.randomUUID()
    set((state) => ({
      toasts: [
        ...state.toasts.slice(-3),
        { ...toast, id, duration: toast.duration ?? (toast.type === 'error' ? 7000 : 4500) },
      ],
    }))
    return id
  },
  dismiss: (id) =>
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}))

export const toast = {
  success: (title: string, description?: string) =>
    useToastStore.getState().push({ type: 'success', title, description }),
  error: (title: string, description?: string) =>
    useToastStore.getState().push({ type: 'error', title, description }),
  info: (title: string, description?: string) =>
    useToastStore.getState().push({ type: 'info', title, description }),
}

function ToastCard({ item }: { item: ToastItem }) {
  const dismiss = useToastStore((state) => state.dismiss)

  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(item.id), item.duration)
    return () => window.clearTimeout(timer)
  }, [item.id, item.duration, dismiss])

  const Icon = item.type === 'success' ? CircleCheck : item.type === 'error' ? CircleAlert : Info
  const accent =
    item.type === 'success' ? 'fg.success' : item.type === 'error' ? 'fg.error' : 'fg.info'

  return (
    <Box
      role={item.type === 'error' ? 'alert' : 'status'}
      aria-live={item.type === 'error' ? 'assertive' : 'polite'}
      bg="bg.panel"
      borderWidth="1px"
      borderColor="border"
      borderRadius="xl"
      boxShadow="lift"
      px="4"
      py="3.5"
      w={{ base: 'calc(100vw - 2rem)', sm: '360px' }}
      css={{
        animation: 'll-toast-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1)',
      }}
    >
      <HStack align="flex-start" gap="3">
        <Box color={accent} mt="0.5" flexShrink={0}>
          <Icon size={18} aria-hidden="true" />
        </Box>
        <VStack align="stretch" gap="0.5" flex="1" minW="0">
          <Text fontWeight="600" fontSize="sm" color="fg">
            {item.title}
          </Text>
          {item.description ? (
            <Text fontSize="sm" color="fg.muted" lineHeight="1.5" wordBreak="break-word">
              {item.description}
            </Text>
          ) : null}
        </VStack>
        <IconButton
          aria-label="Dismiss notification"
          variant="ghost"
          size="xs"
          color="fg.subtle"
          onClick={() => dismiss(item.id)}
        >
          <X size={15} />
        </IconButton>
      </HStack>
    </Box>
  )
}

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts)
  return (
    <Box
      position="fixed"
      zIndex="toast"
      right={{ base: '4', md: '6' }}
      bottom={{ base: '92px', md: '6' }}
      pointerEvents="none"
    >
      <VStack align="flex-end" gap="2.5">
        {toasts.map((item) => (
          <Box key={item.id} pointerEvents="auto">
            <ToastCard item={item} />
          </Box>
        ))}
      </VStack>
    </Box>
  )
}
