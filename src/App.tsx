import { lazy } from 'react'
import { Flex, Spinner, Text, VStack } from '@chakra-ui/react'
import { BookMarked } from 'lucide-react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { AppProviders } from '@/app/Providers'
import { AppShell } from '@/components/layout/AppShell'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  AuthCallbackPage,
  ForgotPasswordPage,
  ResetPasswordPage,
  SignInPage,
  SignUpPage,
} from '@/features/auth/AuthPages'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { NotFoundPage } from '@/features/not-found/NotFoundPage'
import { SetupScreen } from '@/features/setup/SetupScreen'
import { safeNextPath } from '@/lib/utils'

// Secondary pages load on demand so the first paint stays light; every chunk
// is precached by the service worker, so they remain available offline.
const AchievementsPage = lazy(() =>
  import('@/features/achievements/AchievementsPage').then((m) => ({ default: m.AchievementsPage })),
)
const AchievementDetailPage = lazy(() =>
  import('@/features/achievements/AchievementDetailPage').then((m) => ({ default: m.AchievementDetailPage })),
)
const AchievementWizardPage = lazy(() =>
  import('@/features/achievements/AchievementWizardPage').then((m) => ({ default: m.AchievementWizardPage })),
)
const BadgesPage = lazy(() => import('@/features/badges/BadgesPage').then((m) => ({ default: m.BadgesPage })))
const GoalsPage = lazy(() => import('@/features/goals/GoalsPage').then((m) => ({ default: m.GoalsPage })))
const GoalDetailPage = lazy(() =>
  import('@/features/goals/GoalDetailPage').then((m) => ({ default: m.GoalDetailPage })),
)
const InsightsPage = lazy(() =>
  import('@/features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage })),
)
const JournalListPage = lazy(() =>
  import('@/features/journal/JournalListPage').then((m) => ({ default: m.JournalListPage })),
)
const JournalEditorPage = lazy(() =>
  import('@/features/journal/JournalEditorPage').then((m) => ({ default: m.JournalEditorPage })),
)
const JournalDetailPage = lazy(() =>
  import('@/features/journal/JournalDetailPage').then((m) => ({ default: m.JournalDetailPage })),
)
const ProfilePage = lazy(() =>
  import('@/features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const TimelinePage = lazy(() =>
  import('@/features/timeline/TimelinePage').then((m) => ({ default: m.TimelinePage })),
)
const VaultPage = lazy(() => import('@/features/vault/VaultPage').then((m) => ({ default: m.VaultPage })))

function FullPageLoader({ label = 'Gathering your story…' }: { label?: string }) {
  return (
    <Flex minH="100dvh" bg="bg" align="center" justify="center" px="6">
      <VStack gap="4" role="status" aria-live="polite">
        <Flex
          w="44px"
          h="44px"
          borderRadius="xl"
          bg="teal.700"
          color="white"
          align="center"
          justify="center"
          _dark={{ bg: 'teal.400', color: 'teal.950' }}
        >
          <BookMarked size={22} aria-hidden="true" />
        </Flex>
        <Spinner color="teal.500" borderWidth="2px" />
        <Text fontSize="sm" color="fg.muted">
          {label}
        </Text>
      </VStack>
    </Flex>
  )
}

/** Signed-in users should never see the sign-in / sign-up / forgot-password screens. */
function PublicOnly() {
  const { status } = useAuth()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  if (status === 'authenticated') return <Navigate to={next} replace />
  return <Outlet />
}

/** Every journal route requires a live Supabase session. */
function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'unconfigured') return <SetupScreen />
  if (status === 'loading') return <FullPageLoader label="Checking your session…" />
  if (status !== 'authenticated') {
    const target = `${location.pathname}${location.search}`
    const search = target && target !== '/' ? `?next=${encodeURIComponent(target)}` : ''
    return <Navigate to={`/auth/sign-in${search}`} replace />
  }
  return <Outlet />
}

function AppRoutes() {
  const { status } = useAuth()

  if (status === 'unconfigured') return <SetupScreen />
  if (status === 'loading') return <FullPageLoader />

  return (
    <Routes>
      {/* Public-only auth screens */}
      <Route element={<PublicOnly />}>
        <Route path="/auth/sign-in" element={<SignInPage />} />
        <Route path="/auth/sign-up" element={<SignUpPage />} />
        <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      {/* Reachable in any auth state */}
      <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />

      {/* Private journal */}
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/achievements/new" element={<AchievementWizardPage />} />
          <Route path="/achievements/:id" element={<AchievementDetailPage />} />
          <Route path="/achievements/:id/edit" element={<AchievementWizardPage />} />
          <Route path="/badges" element={<BadgesPage />} />
          <Route path="/journal" element={<JournalListPage />} />
          <Route path="/journal/new" element={<JournalEditorPage />} />
          <Route path="/journal/:id" element={<JournalDetailPage />} />
          <Route path="/journal/:id/edit" element={<JournalEditorPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/goals/:id" element={<GoalDetailPage />} />
          <Route path="/vault" element={<VaultPage />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <AppProviders>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  )
}
