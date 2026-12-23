import { Suspense, useEffect, useState, type ReactNode } from 'react'
import {
  Box,
  Circle,
  Drawer,
  Flex,
  HStack,
  IconButton,
  Portal,
  Text,
  VStack,
} from '@chakra-ui/react'
import { useTheme } from 'next-themes'
import { useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  Award,
  BookMarked,
  BookOpen,
  CalendarRange,
  ChartNoAxesColumn,
  House,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Settings,
  Sun,
  Target,
  Trophy,
  UserRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { useProfile } from '@/hooks/queries'
import { QuickAddMenu, QuickAddProvider } from '@/features/quick-add/QuickAdd'
import { SignedImage } from '@/components/media/SignedImage'
import { PageSkeleton, RouterBox, RouterFlex } from '@/components/ui/primitives'
import { AVATAR_BUCKET } from '@/lib/env'
import { qk } from '@/lib/queryKeys'
import { updateProfile } from '@/services/profile'
import { getSupabase } from '@/lib/supabase'
import { toast } from '@/components/ui/toaster'

interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  /** Match nested routes such as /achievements/:id */
  match?: (pathname: string) => boolean
}

const primaryNav: NavItem[] = [
  { label: 'Home', to: '/', icon: House, match: (p) => p === '/' },
  { label: 'Timeline', to: '/timeline', icon: CalendarRange },
  { label: 'Achievements', to: '/achievements', icon: Trophy },
  { label: 'Journal', to: '/journal', icon: BookOpen },
  { label: 'Goals', to: '/goals', icon: Target },
  { label: 'Memory Vault', to: '/vault', icon: Archive },
  { label: 'Profile', to: '/profile', icon: UserRound },
]

const secondaryNav: NavItem[] = [
  { label: 'Badges', to: '/badges', icon: Award },
  { label: 'Insights', to: '/insights', icon: ChartNoAxesColumn },
]

function isActive(item: NavItem, pathname: string): boolean {
  if (item.match) return item.match(pathname)
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <HStack gap="2.5" align="center">
      <Box
        w="34px"
        h="34px"
        borderRadius="lg"
        bg="teal.700"
        color="white"
        display="flex"
        alignItems="center"
        justifyContent="center"
        flexShrink={0}
        _dark={{ bg: 'teal.400', color: 'teal.950' }}
      >
        <BookMarked size={18} strokeWidth={2} aria-hidden="true" />
      </Box>
      {compact ? null : (
        <Box lineHeight="1.05">
          <Text fontFamily="heading" fontSize="1.35rem" fontWeight="500" letterSpacing="-0.01em" color="fg">
            LifeLog
          </Text>
          <Text fontSize="10px" letterSpacing="0.14em" textTransform="uppercase" color="fg.subtle" fontWeight="600">
            Private journal
          </Text>
        </Box>
      )}
    </HStack>
  )
}

export function useIsThemeMounted(): boolean {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted
}

export function ThemeToggleButton() {
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useIsThemeMounted()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const isDark = mounted && resolvedTheme === 'dark'

  async function toggle() {
    const next = isDark ? 'light' : 'dark'
    setTheme(next)
    if (!user) return
    try {
      const updated = await updateProfile(user.id, { theme: next })
      queryClient.setQueryData(qk.profile(user.id), updated)
    } catch {
      // A failed preference sync should never block the local theme change.
    }
  }

  return (
    <IconButton
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Light theme' : 'Dark theme'}
      variant="ghost"
      size="sm"
      color="fg.muted"
      borderRadius="full"
      onClick={() => void toggle()}
      disabled={!mounted}
    >
      {isDark ? <Sun size={18} /> : <Moon size={18} />}
    </IconButton>
  )
}

function NavRow({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const location = useLocation()
  const active = isActive(item, location.pathname)
  const Icon = item.icon
  return (
    <RouterBox
      to={item.to}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      display="flex"
      alignItems="center"
      gap="3"
      px="3"
      py="2.5"
      borderRadius="xl"
      fontSize="sm"
      fontWeight={active ? '600' : '500'}
      color={active ? 'teal.800' : 'fg.muted'}
      bg={active ? 'teal.subtle' : 'transparent'}
      transition="background 140ms ease, color 140ms ease"
      _hover={{ bg: active ? 'teal.subtle' : 'bg.subtle', color: active ? 'teal.800' : 'fg' }}
      _dark={{ color: active ? 'teal.100' : 'fg.muted', bg: active ? 'teal.900' : 'transparent', _hover: { bg: active ? 'teal.900' : 'bg.subtle', color: active ? 'teal.50' : 'fg' } }}
      css={{ textDecoration: 'none' }}
    >
      <Box as="span" display="inline-flex" color={active ? 'teal.600' : 'fg.subtle'} _dark={{ color: active ? 'teal.300' : 'fg.subtle' }}>
        <Icon size={18} strokeWidth={active ? 2.2 : 1.9} aria-hidden="true" />
      </Box>
      {item.label}
    </RouterBox>
  )
}

function UserCard() {
  const { user, signOut } = useAuth()
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const name = profile?.displayName?.trim() || user?.email?.split('@')[0] || 'Friend'

  async function handleSignOut() {
    setBusy(true)
    try {
      await signOut()
      toast.success('Signed out', 'Your local drafts and cached data were cleared from this device.')
      navigate('/auth/sign-in', { replace: true })
    } catch {
      navigate('/auth/sign-in', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <HStack gap="2.5" align="center">
      <RouterBox
        to="/profile"
        flex="1"
        minW="0"
        display="flex"
        alignItems="center"
        gap="2.5"
        p="1.5"
        borderRadius="xl"
        _hover={{ bg: 'bg.subtle' }}
        css={{ textDecoration: 'none' }}
      >
        <Circle size="9" overflow="hidden" bg="teal.700" color="white" flexShrink={0}>
          {profile?.avatarPath ? (
            <SignedImage path={profile.avatarPath} bucket={AVATAR_BUCKET} alt={`${name}’s profile photo`} />
          ) : (
            <Text fontSize="xs" fontWeight="600">
              {name.slice(0, 1).toUpperCase()}
            </Text>
          )}
        </Circle>
        <Box minW="0" lineHeight="1.25">
          <Text fontSize="sm" fontWeight="600" color="fg" truncate>
            {name}
          </Text>
          <Text fontSize="xs" color="fg.subtle" truncate>
            {user?.email ?? ''}
          </Text>
        </Box>
      </RouterBox>
      <IconButton
        aria-label="Sign out"
        title="Sign out"
        variant="ghost"
        size="sm"
        color="fg.muted"
        borderRadius="full"
        onClick={() => void handleSignOut()}
        loading={busy}
      >
        <LogOut size={17} />
      </IconButton>
    </HStack>
  )
}

function DesktopSidebar() {
  return (
    <Flex
      as="aside"
      display={{ base: 'none', md: 'flex' }}
      direction="column"
      position="fixed"
      insetY="0"
      left="0"
      w="256px"
      bg="bg.panel"
      borderRightWidth="1px"
      borderColor="border.muted"
      px="4"
      py="5"
      zIndex="sticky"
      overflowY="auto"
    >
      <Box px="2" mb="6">
        <RouterLink to="/" aria-label="LifeLog home" style={{ textDecoration: 'none' }}>
          <BrandMark />
        </RouterLink>
      </Box>

      <Box mb="5">
        <QuickAddMenu variant="sidebar" />
      </Box>

      <VStack as="nav" aria-label="Primary" align="stretch" gap="0.5">
        {primaryNav.map((item) => (
          <NavRow key={item.to} item={item} />
        ))}
      </VStack>

      <Box borderTopWidth="1px" borderColor="border.muted" my="4" mx="2" />

      <Text px="3" mb="2" fontSize="10px" fontWeight="700" letterSpacing="0.14em" textTransform="uppercase" color="fg.subtle">
        Reflect
      </Text>
      <VStack as="nav" aria-label="Secondary" align="stretch" gap="0.5">
        {secondaryNav.map((item) => (
          <NavRow key={item.to} item={item} />
        ))}
      </VStack>

      <Box flex="1" minH="6" />

      <Box borderTopWidth="1px" borderColor="border.muted" pt="3" mt="4">
        <HStack justify="space-between" px="2" mb="1">
          <Text fontSize="xs" color="fg.subtle">
            Appearance
          </Text>
          <ThemeToggleButton />
        </HStack>
        <UserCard />
      </Box>
    </Flex>
  )
}

const mobileTabs: Array<NavItem | { label: 'add'; to: '' }> = [
  { label: 'Home', to: '/', icon: House, match: (p) => p === '/' },
  { label: 'Timeline', to: '/timeline', icon: CalendarRange },
  { label: 'add', to: '' },
  { label: 'Journal', to: '/journal', icon: BookOpen },
]

const moreNav: NavItem[] = [
  { label: 'Achievements', to: '/achievements', icon: Trophy },
  { label: 'Badges', to: '/badges', icon: Award },
  { label: 'Goals', to: '/goals', icon: Target },
  { label: 'Memory Vault', to: '/vault', icon: Archive },
  { label: 'Insights', to: '/insights', icon: ChartNoAxesColumn },
  { label: 'Profile & settings', to: '/profile', icon: Settings },
]

function MobileTab({ item, onMore }: { item: NavItem; onMore?: () => void }) {
  const location = useLocation()
  const active = isActive(item, location.pathname)
  const Icon = item.icon
  return (
    <RouterFlex
      to={item.to}
      onClick={onMore}
      direction="column"
      align="center"
      justify="center"
      gap="1"
      py="2.5"
      color={active ? 'teal.700' : 'fg.subtle'}
      _dark={{ color: active ? 'teal.300' : 'fg.subtle' }}
      aria-current={active ? 'page' : undefined}
      css={{ textDecoration: 'none' }}
      minW="0"
    >
      <Icon size={21} strokeWidth={active ? 2.3 : 1.8} aria-hidden="true" />
      <Text fontSize="10.5px" fontWeight={active ? '700' : '500'} letterSpacing="0.01em">
        {item.label}
      </Text>
    </RouterFlex>
  )
}

function MobileChrome() {
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreActive = moreNav.some((item) => isActive(item, location.pathname))

  useEffect(() => {
    setMoreOpen(false)
  }, [location.pathname])

  return (
    <>
      <Flex
        as="header"
        display={{ base: 'flex', md: 'none' }}
        position="sticky"
        top="0"
        zIndex="sticky"
        align="center"
        justify="space-between"
        px="4"
        py="3"
        bg="bg.panel"
        borderBottomWidth="1px"
        borderColor="border.muted"
        css={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
      >
        <RouterLink to="/" aria-label="LifeLog home" style={{ textDecoration: 'none' }}>
          <BrandMark />
        </RouterLink>
        <HStack gap="1">
          <ThemeToggleButton />
          <IconButton
            asChild
            aria-label="Open profile and settings"
            variant="ghost"
            size="sm"
            color="fg.muted"
            borderRadius="full"
          >
            <RouterLink to="/profile">
              <UserRound size={19} />
            </RouterLink>
          </IconButton>
        </HStack>
      </Flex>

      <Box
        as="nav"
        aria-label="Primary"
        display={{ base: 'block', md: 'none' }}
        position="fixed"
        left="0"
        right="0"
        bottom="0"
        zIndex="sticky"
        bg="bg.panel"
        borderTopWidth="1px"
        borderColor="border"
        boxShadow="0 -8px 24px -18px rgba(0,0,0,0.25)"
        css={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <Box display="grid" gridTemplateColumns="repeat(5, 1fr)" alignItems="center" px="1">
          {mobileTabs.slice(0, 3).map((item) =>
            item.label === 'add' ? (
              <Flex key="add" justify="center" align="center" position="relative" h="58px">
                <Box position="absolute" top="-22px">
                  <QuickAddMenu variant="fab" />
                </Box>
              </Flex>
            ) : (
              <MobileTab key={item.to} item={item as NavItem} />
            ),
          )}
          <Box position="relative">
            {mobileTabs.slice(3).map((item) => (
              <MobileTab key={item.to} item={item as NavItem} />
            ))}
            {moreActive ? (
              <Box position="absolute" top="1.5" left="50%" ml="9px" w="5px" h="5px" borderRadius="full" bg="orange.400" />
            ) : null}
          </Box>
          <Box
            as="button"
            onClick={() => setMoreOpen(true)}
            display="flex"
            flexDirection="column"
            alignItems="center"
            justifyContent="center"
            gap="1"
            py="2.5"
            color={moreActive ? 'teal.700' : 'fg.subtle'}
            _dark={{ color: moreActive ? 'teal.300' : 'fg.subtle' }}
            aria-label="More pages"
          >
            <MenuIcon size={21} strokeWidth={moreActive ? 2.3 : 1.8} aria-hidden="true" />
            <Text fontSize="10.5px" fontWeight={moreActive ? '700' : '500'}>
              More
            </Text>
          </Box>
        </Box>
      </Box>

      <Drawer.Root open={moreOpen} onOpenChange={(details) => setMoreOpen(details.open)} placement="bottom">
        <Portal>
          <Drawer.Backdrop bg="blackAlpha.500" backdropFilter="blur(3px)" />
          <Drawer.Positioner>
            <Drawer.Content
              bg="bg.panel"
              borderTopRadius="3xl"
              maxH="85dvh"
              css={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            >
              <Drawer.Header px="5" pt="4" pb="2">
                <Drawer.Title fontFamily="heading" fontWeight="500" fontSize="1.5rem">
                  More
                </Drawer.Title>
              </Drawer.Header>
              <Drawer.Body px="4" pb="5" overflowY="auto">
                <VStack align="stretch" gap="0.5">
                  {moreNav.map((item) => (
                    <NavRow key={item.to} item={item} onNavigate={() => setMoreOpen(false)} />
                  ))}
                </VStack>
                <Box borderTopWidth="1px" borderColor="border.muted" my="4" />
                <UserCard />
              </Drawer.Body>
            </Drawer.Content>
          </Drawer.Positioner>
        </Portal>
      </Drawer.Root>
    </>
  )
}

/** Keeps the next-themes class in sync with the saved profile preference. */
function ThemeSync() {
  const { data: profile } = useProfile()
  const { setTheme } = useTheme()
  useEffect(() => {
    if (profile?.theme) setTheme(profile.theme)
  }, [profile?.theme, setTheme])
  return null
}

/**
 * Keeps the persistent Supabase session fresh while the tab is visible and
 * clears the local draft cache if the session has expired server-side.
 */
function SessionKeeper() {
  const { signOut } = useAuth()
  useEffect(() => {
    const supabase = getSupabase()
    let cancelled = false
    async function check() {
      const { data, error } = await supabase.auth.getSession()
      if (cancelled) return
      if (error) return
      if (!data.session) {
        // Refresh token was revoked or expired; drop local private data.
        try {
          await signOut()
        } catch {
          // ignore
        }
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', onVisible)
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void check()
    }, 60_000)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(interval)
    }
  }, [signOut])
  return null
}

export function AppShell({ children }: { children?: ReactNode }) {
  const location = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  return (
    <QuickAddProvider>
      <ThemeSync />
      <SessionKeeper />
      <Box minH="100dvh" bg="bg">
        <DesktopSidebar />
        <MobileChrome />
        <Box
          as="main"
          ml={{ base: '0', md: '256px' }}
          px={{ base: '4', sm: '6', lg: '10' }}
          pt={{ base: '6', md: '9' }}
          pb={{ base: 'calc(112px + env(safe-area-inset-bottom, 0px))', md: '14' }}
        >
          <Box maxW="1120px" mx="auto" key={location.pathname} className="ll-page">
            <Suspense fallback={<PageSkeleton />}>{children ?? <Outlet />}</Suspense>
          </Box>
        </Box>
      </Box>
    </QuickAddProvider>
  )
}
