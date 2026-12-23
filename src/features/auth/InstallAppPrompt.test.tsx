import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChakraProvider } from '@chakra-ui/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, useToastStore } from '@/components/ui/toaster'
import { system } from '@/theme'
import { SignInPage } from './AuthPages'
import { InstallAppPrompt } from './InstallAppPrompt'

type Platform = 'android' | 'ios' | 'desktop'

const mocks = vi.hoisted(() => ({
  state: {
    canPrompt: false,
    installed: false,
    dismissed: false,
    platform: 'android' as Platform,
  },
  promptPwaInstall: vi.fn(),
  dismissPwaInstallPrompt: vi.fn(),
}))

vi.mock('@/lib/pwaInstall', () => ({
  getPwaInstallState: () => mocks.state,
  subscribePwaInstall: () => () => undefined,
  promptPwaInstall: mocks.promptPwaInstall,
  dismissPwaInstallPrompt: mocks.dismissPwaInstallPrompt,
}))

function renderPrompt() {
  return render(
    <ChakraProvider value={system}>
      <InstallAppPrompt />
      <Toaster />
    </ChakraProvider>,
  )
}

beforeEach(() => {
  mocks.state.canPrompt = false
  mocks.state.installed = false
  mocks.state.dismissed = false
  mocks.state.platform = 'android'
  mocks.promptPwaInstall.mockReset()
  mocks.dismissPwaInstallPrompt.mockReset()
  useToastStore.setState({ toasts: [] })
})

describe('InstallAppPrompt', () => {
  it('shows a download link by default and explains how to install when no native prompt exists', async () => {
    const user = userEvent.setup()
    renderPrompt()

    expect(screen.getByText('Download the LifeLog app')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /download app/i }))

    expect(await screen.findByText('Install the LifeLog app')).toBeInTheDocument()
    expect(screen.getByText(/Install app/i)).toBeInTheDocument()
    expect(mocks.promptPwaInstall).not.toHaveBeenCalled()
  })

  it('shows platform-specific instructions', async () => {
    const user = userEvent.setup()
    mocks.state.platform = 'ios'
    renderPrompt()

    await user.click(screen.getByRole('button', { name: /download app/i }))

    expect(await screen.findByText(/Add to Home Screen/i)).toBeInTheDocument()
    expect(screen.getByText(/Safari/i)).toBeInTheDocument()
  })

  it('triggers the native browser install prompt when available', async () => {
    const user = userEvent.setup()
    mocks.state.canPrompt = true
    mocks.promptPwaInstall.mockResolvedValue('accepted')
    renderPrompt()

    await user.click(screen.getByRole('button', { name: /download app/i }))

    expect(mocks.promptPwaInstall).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('LifeLog is installed')).toBeInTheDocument()
    expect(screen.queryByText('Install the LifeLog app')).not.toBeInTheDocument()
  })

  it('falls back to instructions if the native prompt is unavailable', async () => {
    const user = userEvent.setup()
    mocks.state.canPrompt = true
    mocks.promptPwaInstall.mockResolvedValue('unavailable')
    renderPrompt()

    await user.click(screen.getByRole('button', { name: /download app/i }))

    await waitFor(() => expect(screen.getByText('Install the LifeLog app')).toBeInTheDocument())
  })

  it('can be dismissed', async () => {
    const user = userEvent.setup()
    renderPrompt()

    await user.click(screen.getByRole('button', { name: /dismiss app download link/i }))
    expect(mocks.dismissPwaInstallPrompt).toHaveBeenCalledTimes(1)
  })

  it('is hidden once installed or dismissed', () => {
    mocks.state.installed = true
    const installed = renderPrompt()
    expect(screen.queryByRole('region', { name: /download the lifelog app/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /download app/i })).not.toBeInTheDocument()
    installed.unmount()

    mocks.state.installed = false
    mocks.state.dismissed = true
    renderPrompt()
    expect(screen.queryByRole('region', { name: /download the lifelog app/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /download app/i })).not.toBeInTheDocument()
  })

  it('appears on the login page for first-time visitors', () => {
    render(
      <ChakraProvider value={system}>
        <MemoryRouter initialEntries={['/auth/sign-in']}>
          <SignInPage />
        </MemoryRouter>
      </ChakraProvider>,
    )

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByText('Download the LifeLog app')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /download app/i })).toBeInTheDocument()
  })
})
