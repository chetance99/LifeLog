/**
 * Captures the browser's PWA install prompt so the login screen can offer a
 * "Download app" link on a visitor's first visit.
 *
 * Chrome / Edge / Samsung Internet fire `beforeinstallprompt` once the app is
 * installable. The event has to be kept and triggered later from a user click.
 * Browsers without the event (iOS Safari, Firefox) get step-by-step install
 * instructions instead.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export type InstallPlatform = 'android' | 'ios' | 'desktop'
export type InstallPromptOutcome = 'accepted' | 'dismissed' | 'unavailable'

export interface PwaInstallState {
  /** A native install prompt is available to trigger from a click. */
  canPrompt: boolean
  /** Running as an installed app, or the browser just finished installing it. */
  installed: boolean
  /** The visitor closed the download link; don't show it on this browser again. */
  dismissed: boolean
  platform: InstallPlatform
}

const DISMISS_KEY = 'lifelog-install-link-dismissed'
const listeners = new Set<() => void>()

let deferredPrompt: BeforeInstallPromptEvent | null = null
let installedThisSession = false
let initialized = false
let cached: PwaInstallState | null = null

function detectPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'desktop'
  const ua = navigator.userAgent
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
  // iPadOS 13+ reports a Macintosh desktop user agent.
  if (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return 'ios'
  return 'desktop'
}

function isStandalone() {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  const media = window.matchMedia?.('(display-mode: standalone)')
  return Boolean(nav.standalone) || media?.matches === true
}

function isDismissed() {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

function computeState(): PwaInstallState {
  return {
    canPrompt: deferredPrompt !== null,
    installed: installedThisSession || isStandalone(),
    dismissed: isDismissed(),
    platform: detectPlatform(),
  }
}

function emit() {
  cached = computeState()
  for (const listener of [...listeners]) listener()
}

export function initPwaInstallCapture() {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  window.addEventListener('beforeinstallprompt', (event) => {
    // Without preventDefault the browser shows its own mini-infobar / prompt.
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    emit()
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    installedThisSession = true
    emit()
  })

  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', emit)
}

export function getPwaInstallState(): PwaInstallState {
  if (!cached) cached = computeState()
  return cached
}

export function subscribePwaInstall(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Triggers the browser's native install prompt. Returns `unavailable` if none is pending. */
export async function promptPwaInstall(): Promise<InstallPromptOutcome> {
  const promptEvent = deferredPrompt
  if (!promptEvent) return 'unavailable'

  // A captured event can only be prompted once; clear it so the link falls
  // back to the instructions dialog if the visitor wants to try again.
  deferredPrompt = null
  emit()

  try {
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    if (choice.outcome === 'accepted') {
      installedThisSession = true
      emit()
      return 'accepted'
    }
    return 'dismissed'
  } catch {
    return 'unavailable'
  }
}

export function dismissPwaInstallPrompt() {
  try {
    window.localStorage.setItem(DISMISS_KEY, '1')
  } catch {
    // Storage can be unavailable (private mode); still hide it for this visit.
  }
  emit()
}
