import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/Providers'
import { AuthCallbackPage, ResetPasswordPage } from './AuthPages'
import { useAuth } from './AuthProvider'

type AuthListener = (event: string, session: unknown) => void

const harness = vi.hoisted(() => {
  const state: {
    session: unknown
    verifyCalls: Array<{ token_hash?: string; type?: string }>
    signOutCalls: number
  } = { session: null, verifyCalls: [], signOutCalls: 0 }
  const listeners = new Set<AuthListener>()

  const makeSession = (id: string, email: string) => ({
    access_token: `access-${id}`,
    refresh_token: `refresh-${id}`,
    expires_in: 3600,
    expires_at: 4_000_000_000,
    token_type: 'bearer',
    user: {
      id,
      email,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-01-01T00:00:00.000Z',
    },
  })

  const emit = (event: string, session: unknown) => {
    for (const listener of [...listeners]) listener(event, session)
  }

  const fakeAuth = {
    getSession: async () => ({ data: { session: state.session }, error: null }),
    onAuthStateChange: (listener: AuthListener) => {
      listeners.add(listener)
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              listeners.delete(listener)
            },
          },
        },
      }
    },
    verifyOtp: async (params: { token_hash?: string; type?: string }) => {
      state.verifyCalls.push(params)
      if (params.token_hash === 'valid-signup' || params.token_hash === 'valid-recovery') {
        const next = makeSession('chetan-id', 'chetan@example.com')
        state.session = next
        emit(params.type === 'recovery' ? 'PASSWORD_RECOVERY' : 'SIGNED_IN', next)
        return { data: { user: next.user, session: next }, error: null }
      }
      return {
        data: { user: null, session: null },
        error: { code: 'otp_expired', message: 'Email link is invalid or has expired', status: 403 },
      }
    },
    signOut: async () => {
      state.signOutCalls += 1
      state.session = null
      emit('SIGNED_OUT', null)
      return { error: null }
    },
  }

  return { state, listeners, fakeAuth, makeSession, emit }
})

vi.mock('@/lib/env', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/env')>()
  return {
    ...actual,
    isSupabaseConfigured: true,
    supabaseConfig: { url: 'https://example.supabase.co', key: 'sb_publishable_test_key_1234567890' },
  }
})

vi.mock('@/lib/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supabase')>()
  const client = { auth: harness.fakeAuth }
  return { ...actual, supabase: client, getSupabase: () => client }
})

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, () => undefined],
    offlineReady: [false, () => undefined],
    updateServiceWorker: async () => undefined,
  }),
}))

function HomeProbe() {
  const { status, user } = useAuth()
  return <div>{status === 'authenticated' ? `home:${user?.email}` : `home:${status}`}</div>
}

function renderAt(path: string) {
  window.history.replaceState(null, '', path)
  return render(
    <AppProviders>
      <BrowserRouter>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
          <Route path="/auth/sign-in" element={<div>signin-page</div>} />
          <Route path="/" element={<HomeProbe />} />
        </Routes>
      </BrowserRouter>
    </AppProviders>,
  )
}

describe('email link verification', () => {
  beforeEach(() => {
    harness.listeners.clear()
    harness.state.verifyCalls.length = 0
    harness.state.signOutCalls = 0
    harness.state.session = harness.makeSession('xorg-id', 'xorg.ce99@example.com')
  })

  it('switches to the confirmed account when a token-hash link is opened while another account is signed in', async () => {
    renderAt('/auth/callback?token_hash=valid-signup&type=signup')

    await waitFor(() => expect(screen.getByText('home:chetan@example.com')).toBeInTheDocument(), {
      timeout: 3000,
    })
    expect(harness.state.verifyCalls).toEqual([{ token_hash: 'valid-signup', type: 'signup' }])
    expect(screen.queryByText('home:xorg.ce99@example.com')).not.toBeInTheDocument()
  })

  it('does not fall back to the already signed-in account when a token-hash link is invalid', async () => {
    renderAt('/auth/callback?token_hash=expired-token&type=signup')

    expect(await screen.findByText('This link needs renewing')).toBeInTheDocument()
    expect(screen.getByText('Email link is invalid or has expired')).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(screen.queryByText('home:xorg.ce99@example.com')).not.toBeInTheDocument()
    expect(window.location.pathname).toBe('/auth/callback')
  })

  it('explains a legacy code link opened in another browser instead of showing the current account', async () => {
    const user = userEvent.setup()
    renderAt('/auth/callback?code=stale-code')

    expect(await screen.findByText('Finish on the sign-in page')).toBeInTheDocument()
    expect(screen.queryByText('home:xorg.ce99@example.com')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /sign out and continue/i }))
    expect(await screen.findByText('signin-page')).toBeInTheDocument()
    expect(harness.state.signOutCalls).toBe(1)
  })

  it('shows the reset form only after a recovery token-hash link verifies', async () => {
    renderAt('/auth/reset-password?token_hash=valid-recovery&type=recovery')

    expect(await screen.findByText('Choose a new password')).toBeInTheDocument()
    expect(harness.state.verifyCalls).toEqual([{ token_hash: 'valid-recovery', type: 'recovery' }])
  })

  it('refuses to show the reset form for an invalid recovery link while another account is signed in', async () => {
    renderAt('/auth/reset-password?token_hash=expired-token&type=recovery')

    expect(await screen.findByText('This link needs renewing')).toBeInTheDocument()
    expect(screen.queryByText('Choose a new password')).not.toBeInTheDocument()
  })
})
