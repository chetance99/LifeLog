import { afterEach, describe, expect, it, vi } from 'vitest'

const DISMISS_KEY = 'lifelog-install-link-dismissed'

interface PromptEvent extends Event {
  prompt: ReturnType<typeof vi.fn>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function makePromptEvent(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as PromptEvent
  event.prompt = vi.fn().mockResolvedValue(undefined)
  event.userChoice = Promise.resolve({ outcome, platform: 'web' })
  return event
}

async function loadModule() {
  vi.resetModules()
  return await import('./pwaInstall')
}

afterEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
  document.querySelectorAll('[data-test-install]').forEach((el) => el.remove())
})

describe('pwaInstall', () => {
  it('captures beforeinstallprompt and triggers it on demand', async () => {
    const { initPwaInstallCapture, getPwaInstallState, promptPwaInstall } = await loadModule()
    initPwaInstallCapture()

    expect(getPwaInstallState().canPrompt).toBe(false)
    expect(await promptPwaInstall()).toBe('unavailable')

    const event = makePromptEvent('accepted')
    window.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
    expect(getPwaInstallState().canPrompt).toBe(true)

    expect(await promptPwaInstall()).toBe('accepted')
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(getPwaInstallState().canPrompt).toBe(false)
    expect(getPwaInstallState().installed).toBe(true)
  })

  it('keeps the link available after a dismissed native prompt', async () => {
    const { initPwaInstallCapture, getPwaInstallState, promptPwaInstall } = await loadModule()
    initPwaInstallCapture()
    window.dispatchEvent(makePromptEvent('dismissed'))

    expect(await promptPwaInstall()).toBe('dismissed')
    expect(getPwaInstallState().installed).toBe(false)
    expect(getPwaInstallState().canPrompt).toBe(false)
    expect(await promptPwaInstall()).toBe('unavailable')
  })

  it('remembers dismissal in localStorage across visits', async () => {
    const first = await loadModule()
    first.dismissPwaInstallPrompt()
    expect(window.localStorage.getItem(DISMISS_KEY)).toBe('1')
    expect(first.getPwaInstallState().dismissed).toBe(true)

    const second = await loadModule()
    expect(second.getPwaInstallState().dismissed).toBe(true)
  })

  it('hides the link when launched as an installed app', async () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia
    try {
      const { getPwaInstallState } = await loadModule()
      expect(getPwaInstallState().installed).toBe(true)
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it('detects the visitor platform for install instructions', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36',
    )
    let mod = await loadModule()
    expect(mod.getPwaInstallState().platform).toBe('android')

    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
    )
    mod = await loadModule()
    expect(mod.getPwaInstallState().platform).toBe('ios')

    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
    )
    mod = await loadModule()
    expect(mod.getPwaInstallState().platform).toBe('desktop')
  })
})
