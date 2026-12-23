import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { Box, Button, Circle, HStack, Text, VStack } from '@chakra-ui/react'
import { Download, MoreVertical, Share, Smartphone, SquarePlus, X } from 'lucide-react'
import { AppDialog } from '@/components/ui/primitives'
import { toast } from '@/components/ui/toaster'
import {
  dismissPwaInstallPrompt,
  getPwaInstallState,
  promptPwaInstall,
  subscribePwaInstall,
  type InstallPlatform,
} from '@/lib/pwaInstall'

function GuideStep({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <HStack align="flex-start" gap="3">
      <Circle size="7" bg="teal.subtle" color="teal.fg" flexShrink={0} mt="0.5">
        {icon ?? null}
      </Circle>
      <Text fontSize="sm" color="fg.muted" lineHeight="1.6" flex="1">
        {children}
      </Text>
    </HStack>
  )
}

function InstallGuide({ platform }: { platform: InstallPlatform }) {
  if (platform === 'ios') {
    return (
      <VStack align="stretch" gap="4">
        <GuideStep icon={<Share size={15} aria-hidden="true" />}>
          Open this page in Safari, then tap the <strong>Share</strong> button in the toolbar.
        </GuideStep>
        <GuideStep icon={<SquarePlus size={15} aria-hidden="true" />}>
          Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
        </GuideStep>
        <Text fontSize="xs" color="fg.subtle" lineHeight="1.55">
          LifeLog will appear on your home screen and open like a regular app.
        </Text>
      </VStack>
    )
  }

  if (platform === 'android') {
    return (
      <VStack align="stretch" gap="4">
        <GuideStep icon={<MoreVertical size={15} aria-hidden="true" />}>
          Open this page in Chrome, tap the <strong>menu</strong> in the top-right corner, then choose{' '}
          <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
        </GuideStep>
        <GuideStep icon={<Smartphone size={15} aria-hidden="true" />}>
          Confirm the install. LifeLog will appear in your app drawer and on your home screen.
        </GuideStep>
      </VStack>
    )
  }

  return (
    <VStack align="stretch" gap="4">
      <Box>
        <Text fontSize="sm" fontWeight="600" color="fg" mb="1">
          On this computer
        </Text>
        <Text fontSize="sm" color="fg.muted" lineHeight="1.6">
          In Chrome or Edge, click the install icon in the address bar, or open the browser menu and choose{' '}
          <strong>Install LifeLog</strong>.
        </Text>
      </Box>
      <Box>
        <Text fontSize="sm" fontWeight="600" color="fg" mb="1">
          On your phone
        </Text>
        <Text fontSize="sm" color="fg.muted" lineHeight="1.6">
          Open <strong>LifeLog</strong> in Chrome on Android or Safari on iPhone, then choose{' '}
          <strong>Install app</strong> or <strong>Add to Home Screen</strong> from the browser menu.
        </Text>
      </Box>
    </VStack>
  )
}

/**
 * Small, dismissible link shown on the login / sign-up screens for first-time
 * visitors: installs the PWA directly when the browser allows it, otherwise
 * explains how to add it to the home screen.
 */
export function InstallAppPrompt() {
  const state = useSyncExternalStore(subscribePwaInstall, getPwaInstallState, getPwaInstallState)
  const [installing, setInstalling] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)

  if (state.installed || state.dismissed) return null

  async function handleDownload() {
    if (!state.canPrompt) {
      setGuideOpen(true)
      return
    }
    setInstalling(true)
    try {
      const outcome = await promptPwaInstall()
      if (outcome === 'accepted') {
        toast.success('LifeLog is installed', 'Open it from your home screen or app list.')
      } else if (outcome === 'unavailable') {
        setGuideOpen(true)
      }
    } finally {
      setInstalling(false)
    }
  }

  return (
    <>
      <Box
        role="region"
        aria-label="Download the LifeLog app"
        bg="bg.subtle"
        borderWidth="1px"
        borderColor="border"
        borderRadius="xl"
        px="4"
        py="3.5"
        mb="6"
      >
        <HStack align="flex-start" gap="3">
          <Circle size="9" bg="teal.subtle" color="teal.fg" flexShrink={0}>
            <Smartphone size={17} aria-hidden="true" />
          </Circle>
          <Box flex="1" minW="0">
            <Text fontWeight="600" fontSize="sm" lineHeight="1.4" color="fg">
              Download the LifeLog app
            </Text>
            <Text fontSize="xs" color="fg.muted" lineHeight="1.55" mt="0.5">
              Install it on your phone for quick, full-screen access.
            </Text>
          </Box>
          <Button
            variant="ghost"
            size="xs"
            px="1.5"
            color="fg.subtle"
            aria-label="Dismiss app download link"
            onClick={dismissPwaInstallPrompt}
          >
            <X size={15} />
          </Button>
        </HStack>
        <Button
          variant="outline"
          size="sm"
          w="100%"
          mt="3"
          loading={installing}
          loadingText="Opening installer…"
          onClick={() => void handleDownload()}
        >
          <Download size={15} aria-hidden="true" /> Download app
        </Button>
      </Box>

      <AppDialog
        open={guideOpen}
        onOpenChange={setGuideOpen}
        size="sm"
        title="Install the LifeLog app"
        description="Add LifeLog to your home screen for quick, full-screen access."
        footer={
          <Button colorPalette="teal" onClick={() => setGuideOpen(false)}>
            Got it
          </Button>
        }
      >
        <InstallGuide platform={state.platform} />
      </AppDialog>
    </>
  )
}
