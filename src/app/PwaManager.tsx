import { useEffect, useState } from 'react'
import { Box, Button, HStack, Text } from '@chakra-ui/react'
import { RefreshCw, WifiOff, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useOnlineStatus } from '@/hooks/useUtility'

/**
 * Registers the precache service worker (app shell only) and surfaces update
 * and connectivity state. Server data and private media are never cached by
 * the service worker: it only precaches built static assets.
 */
export function PwaManager() {
  const online = useOnlineStatus()
  const [dismissedOffline, setDismissedOffline] = useState(false)
  const [updateDismissed, setUpdateDismissed] = useState(false)

  useEffect(() => {
    if (online) setDismissedOffline(false)
  }, [online])

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisterError: () => {
      // Registration failures are non-fatal; the app keeps working online.
    },
  })

  useEffect(() => {
    if (!offlineReady) return
    const timer = window.setTimeout(() => setOfflineReady(false), 4000)
    return () => window.clearTimeout(timer)
  }, [offlineReady, setOfflineReady])

  useEffect(() => {
    if (!needRefresh) setUpdateDismissed(false)
  }, [needRefresh])

  const showOffline = !online && !dismissedOffline
  const showUpdate = needRefresh && !updateDismissed
  const showReady = offlineReady && !showUpdate && !showOffline

  if (!showOffline && !showUpdate && !showReady) return null

  return (
    <Box
      position="fixed"
      top={{ base: 'calc(env(safe-area-inset-top, 0px) + 10px)', md: '14px' }}
      left="50%"
      transform="translateX(-50%)"
      zIndex="banner"
      w={{ base: 'calc(100vw - 1.5rem)', md: 'auto' }}
      maxW="calc(100vw - 1.5rem)"
      pointerEvents="none"
    >
      {showUpdate ? (
        <HStack
          role="status"
          bg="teal.800"
          color="white"
          borderRadius="full"
          boxShadow="lift"
          pl="4"
          pr="1.5"
          py="1.5"
          gap="3"
          pointerEvents="auto"
          _dark={{ bg: 'teal.300', color: 'teal.950' }}
        >
          <RefreshCw size={15} aria-hidden="true" />
          <Text fontSize="sm" fontWeight="500">
            A new version of LifeLog is ready.
          </Text>
          <Button
            size="xs"
            borderRadius="full"
            bg="white"
            color="teal.900"
            _hover={{ bg: 'whiteAlpha.900' }}
            onClick={() => void updateServiceWorker(true)}
          >
            Refresh
          </Button>
          <Button
            size="xs"
            variant="ghost"
            color="inherit"
            px="1.5"
            aria-label="Dismiss update notice"
            onClick={() => {
              setUpdateDismissed(true)
              setNeedRefresh(false)
            }}
          >
            <X size={14} />
          </Button>
        </HStack>
      ) : showOffline ? (
        <HStack
          role="status"
          bg="bg.panel"
          color="fg"
          borderWidth="1px"
          borderColor="border.emphasized"
          borderRadius="full"
          boxShadow="card"
          pl="4"
          pr="1.5"
          py="1.5"
          gap="2.5"
          pointerEvents="auto"
        >
          <Box color="fg.warning" display="inline-flex">
            <WifiOff size={15} aria-hidden="true" />
          </Box>
          <Text fontSize="sm" fontWeight="500">
            You’re offline. Saved pages stay available; changes need a connection.
          </Text>
          <Button
            size="xs"
            variant="ghost"
            color="fg.muted"
            px="1.5"
            aria-label="Dismiss offline notice"
            onClick={() => setDismissedOffline(true)}
          >
            <X size={14} />
          </Button>
        </HStack>
      ) : (
        <HStack
          role="status"
          bg="bg.panel"
          color="fg"
          borderWidth="1px"
          borderColor="border"
          borderRadius="full"
          boxShadow="card"
          px="4"
          py="2"
          gap="2"
          pointerEvents="auto"
        >
          <Box w="7px" h="7px" borderRadius="full" bg="fg.success" aria-hidden="true" />
          <Text fontSize="sm">LifeLog is ready to use offline.</Text>
        </HStack>
      )}
    </Box>
  )
}
