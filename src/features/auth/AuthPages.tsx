import { useEffect, useRef, useState, type ComponentProps } from 'react'
import {
  Box,
  Button,
  Circle,
  Field,
  HStack,
  Heading,
  Input,
  InputGroup,
  Spinner,
  Text,
  VStack,
} from '@chakra-ui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, MailCheck, ShieldAlert } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { InlineError } from '@/components/ui/primitives'
import { toast } from '@/components/ui/toaster'
import type { EmailOtpType } from '@supabase/supabase-js'
import { getErrorMessage } from '@/lib/supabase'
import { safeNextPath } from '@/lib/utils'
import {
  resendConfirmation,
  sendPasswordReset,
  signInWithEmail,
  signUpWithEmail,
  updatePassword,
  verifyEmailOtp,
} from '@/services/auth'
import { AuthLayout } from './AuthLayout'
import { useAuth } from './AuthProvider'

const linkStyle = { color: 'teal.600', fontWeight: '600', textDecoration: 'none', _dark: { color: 'teal.300' } } as const

function PasswordInput({
  id,
  placeholder,
  autoComplete,
  ...rest
}: Omit<ComponentProps<typeof Input>, 'type'> & { id: string }) {
  const [visible, setVisible] = useState(false)
  return (
    <InputGroup
      endElement={
        <Button
          type="button"
          variant="ghost"
          size="xs"
          px="1.5"
          color="fg.subtle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </Button>
      }
    >
      <Input
        id={id}
        type={visible ? 'text' : 'password'}
        placeholder={placeholder}
        autoComplete={autoComplete}
        pr="10"
        {...rest}
      />
    </InputGroup>
  )
}

// ---------------------------------------------------------------------------
// Sign in
// ---------------------------------------------------------------------------

const signInSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
})
type SignInValues = z.infer<typeof signInSchema>

export function SignInPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const [formError, setFormError] = useState<string | null>(null)
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    setUnconfirmedEmail(null)
    setResent(false)
    try {
      await signInWithEmail(values.email.trim(), values.password)
      navigate(next, { replace: true })
    } catch (error) {
      const message = getErrorMessage(error)
      setFormError(message)
      const code = (error as { code?: string })?.code
      const lower = ((error as { message?: string })?.message ?? '').toLowerCase()
      if (code === 'email_not_confirmed' || lower.includes('email not confirmed')) {
        setUnconfirmedEmail(values.email.trim())
      }
    }
  })

  async function handleResend() {
    const email = unconfirmedEmail ?? getValues('email').trim()
    if (!email) return
    setResending(true)
    try {
      await resendConfirmation(email)
      setResent(true)
      toast.success('Confirmation email sent', 'Check your inbox and spam folder for the link.')
    } catch (error) {
      toast.error('Could not resend the email', getErrorMessage(error))
    } finally {
      setResending(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue your record of achievements, memories and plans."
      showInstallPrompt
      footer={
        <Text>
          New to LifeLog?{' '}
          <RouterLink to={`/auth/sign-up${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} style={linkStyle}>
            Create an account
          </RouterLink>
        </Text>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <VStack align="stretch" gap="4">
          {formError ? (
            <InlineError>
              {formError}
              {unconfirmedEmail ? (
                <Box mt="2">
                  {resent ? (
                    <Text>Confirmation email sent. Check your inbox.</Text>
                  ) : (
                    <Button size="xs" variant="outline" onClick={() => void handleResend()} loading={resending}>
                      Resend confirmation email
                    </Button>
                  )}
                </Box>
              ) : null}
            </InlineError>
          ) : null}

          <Field.Root invalid={Boolean(errors.email)} required>
            <Field.Label htmlFor="signin-email">Email</Field.Label>
            <Input
              id="signin-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              autoFocus
              {...register('email')}
            />
            <Field.ErrorText>{errors.email?.message}</Field.ErrorText>
          </Field.Root>

          <Field.Root invalid={Boolean(errors.password)} required>
            <HStack justify="space-between" w="100%">
              <Field.Label htmlFor="signin-password">Password</Field.Label>
              <RouterLink to="/auth/forgot-password" style={{ ...linkStyle, fontSize: '13px' }}>
                Forgot password?
              </RouterLink>
            </HStack>
            <PasswordInput
              id="signin-password"
              autoComplete="current-password"
              placeholder="Your password"
              {...register('password')}
            />
            <Field.ErrorText>{errors.password?.message}</Field.ErrorText>
          </Field.Root>

          <Button type="submit" colorPalette="teal" size="lg" w="100%" mt="1" loading={isSubmitting} loadingText="Signing in…">
            Sign in
          </Button>
        </VStack>
      </form>
    </AuthLayout>
  )
}

// ---------------------------------------------------------------------------
// Sign up
// ---------------------------------------------------------------------------

const signUpSchema = z
  .object({
    displayName: z.string().trim().min(1, 'Tell us what to call you.').max(80, 'Keep your name under 80 characters.'),
    email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .regex(/[A-Za-z]/, 'Include at least one letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  })
type SignUpValues = z.infer<typeof signUpSchema>

export function SignUpPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const [formError, setFormError] = useState<string | null>(null)
  const [awaitingEmail, setAwaitingEmail] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { displayName: '', email: '', password: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    setResent(false)
    try {
      const data = await signUpWithEmail(values.displayName.trim(), values.email.trim(), values.password)
      if (data.session) {
        navigate(next, { replace: true })
      } else {
        setAwaitingEmail(values.email.trim())
      }
    } catch (error) {
      setFormError(getErrorMessage(error))
    }
  })

  async function handleResend() {
    if (!awaitingEmail) return
    setResending(true)
    try {
      await resendConfirmation(awaitingEmail)
      setResent(true)
      toast.success('Confirmation email sent')
    } catch (error) {
      toast.error('Could not resend the email', getErrorMessage(error))
    } finally {
      setResending(false)
    }
  }

  if (awaitingEmail) {
    return (
      <AuthLayout
        title="Check your inbox"
        subtitle="One quick step to confirm it’s really you."
        footer={
          <Text>
            Already confirmed?{' '}
            <RouterLink to="/auth/sign-in" style={linkStyle}>
              Sign in
            </RouterLink>
          </Text>
        }
      >
        <VStack align="stretch" gap="5">
          <Circle size="14" bg="teal.subtle" color="teal.fg" alignSelf="flex-start">
            <MailCheck size={26} aria-hidden="true" />
          </Circle>
          <Text color="fg.muted" lineHeight="1.65">
            We sent a confirmation link to{' '}
            <Text as="span" fontWeight="600" color="fg">
              {awaitingEmail}
            </Text>
            . Open it on this device to activate your account, then you’ll be taken straight to your journal.
          </Text>
          <Box bg="bg.subtle" borderWidth="1px" borderColor="border.muted" borderRadius="xl" px="4" py="3">
            <Text fontSize="sm" color="fg.muted">
              Can’t find it? Check your spam or promotions folder. The link expires after a while, so you can request a
              fresh one below.
            </Text>
          </Box>
          {resent ? (
            <Text fontSize="sm" color="fg.success" fontWeight="500">
              A fresh confirmation email is on its way.
            </Text>
          ) : null}
          <Button variant="outline" onClick={() => void handleResend()} loading={resending} loadingText="Sending…">
            Resend confirmation email
          </Button>
        </VStack>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Begin your LifeLog"
      subtitle="A private place to record what you’ve done and where you’re headed."
      showInstallPrompt
      footer={
        <Text>
          Already have an account?{' '}
          <RouterLink to={`/auth/sign-in${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} style={linkStyle}>
            Sign in
          </RouterLink>
        </Text>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <VStack align="stretch" gap="4">
          {formError ? <InlineError>{formError}</InlineError> : null}

          <Field.Root invalid={Boolean(errors.displayName)} required>
            <Field.Label htmlFor="signup-name">What should we call you?</Field.Label>
            <Input id="signup-name" autoComplete="name" placeholder="Your name" autoFocus {...register('displayName')} />
            <Field.ErrorText>{errors.displayName?.message}</Field.ErrorText>
          </Field.Root>

          <Field.Root invalid={Boolean(errors.email)} required>
            <Field.Label htmlFor="signup-email">Email</Field.Label>
            <Input
              id="signup-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              {...register('email')}
            />
            <Field.ErrorText>{errors.email?.message}</Field.ErrorText>
          </Field.Root>

          <Field.Root invalid={Boolean(errors.password)} required>
            <Field.Label htmlFor="signup-password">Password</Field.Label>
            <PasswordInput
              id="signup-password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              {...register('password')}
            />
            <Field.HelperText>Use 8+ characters with at least one letter and one number.</Field.HelperText>
            <Field.ErrorText>{errors.password?.message}</Field.ErrorText>
          </Field.Root>

          <Field.Root invalid={Boolean(errors.confirmPassword)} required>
            <Field.Label htmlFor="signup-confirm">Confirm password</Field.Label>
            <PasswordInput
              id="signup-confirm"
              autoComplete="new-password"
              placeholder="Type it again"
              {...register('confirmPassword')}
            />
            <Field.ErrorText>{errors.confirmPassword?.message}</Field.ErrorText>
          </Field.Root>

          <Button type="submit" colorPalette="teal" size="lg" w="100%" mt="1" loading={isSubmitting} loadingText="Creating account…">
            Create my account
          </Button>
          <Text fontSize="xs" color="fg.subtle" textAlign="center" lineHeight="1.5">
            By creating an account you agree to keep this journal for yourself. Your entries are private and never shared.
          </Text>
        </VStack>
      </form>
    </AuthLayout>
  )
}

// ---------------------------------------------------------------------------
// Forgot password
// ---------------------------------------------------------------------------

const forgotSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
})
type ForgotValues = z.infer<typeof forgotSchema>

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await sendPasswordReset(values.email.trim())
      setSentTo(values.email.trim())
    } catch (error) {
      setFormError(getErrorMessage(error))
    }
  })

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we’ll send you a secure link to choose a new password."
      footer={
        <Text>
          Remembered it?{' '}
          <RouterLink to="/auth/sign-in" style={linkStyle}>
            Back to sign in
          </RouterLink>
        </Text>
      }
    >
      {sentTo ? (
        <VStack align="stretch" gap="4">
          <Circle size="14" bg="teal.subtle" color="teal.fg" alignSelf="flex-start">
            <MailCheck size={26} aria-hidden="true" />
          </Circle>
          <Text color="fg.muted" lineHeight="1.65">
            If an account exists for{' '}
            <Text as="span" fontWeight="600" color="fg">
              {sentTo}
            </Text>
            , a password reset link is on its way. Open it on this device to set a new password.
          </Text>
          <Button variant="outline" onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
        </VStack>
      ) : (
        <form onSubmit={onSubmit} noValidate>
          <VStack align="stretch" gap="4">
            {formError ? <InlineError>{formError}</InlineError> : null}
            <Field.Root invalid={Boolean(errors.email)} required>
              <Field.Label htmlFor="forgot-email">Email</Field.Label>
              <Input
                id="forgot-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                autoFocus
                {...register('email')}
              />
              <Field.ErrorText>{errors.email?.message}</Field.ErrorText>
            </Field.Root>
            <Button type="submit" colorPalette="teal" size="lg" w="100%" loading={isSubmitting} loadingText="Sending link…">
              Send reset link
            </Button>
          </VStack>
        </form>
      )}
    </AuthLayout>
  )
}

// ---------------------------------------------------------------------------
// Reset password (after following the recovery link)
// ---------------------------------------------------------------------------

const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .regex(/[A-Za-z]/, 'Include at least one letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  })
type ResetValues = z.infer<typeof resetSchema>

export function ResetPasswordPage() {
  const { status, user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const otp = useEmailOtpLink()
  const [formError, setFormError] = useState<string | null>(null)
  const [waited, setWaited] = useState(false)
  const [legacyCodePending, setLegacyCodePending] = useState(() => params.has('code'))
  const legacyCodeInUrl = params.has('code')

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirmPassword: '' } })

  // Default-template links redirect with a PKCE `code` that stays in the URL
  // when this browser cannot exchange it (for example a different device).
  useEffect(() => {
    if (!legacyCodeInUrl || otp.kind !== 'none' || status === 'loading') return
    setLegacyCodePending(new URLSearchParams(window.location.search).has('code'))
  }, [legacyCodeInUrl, otp.kind, status])

  useEffect(() => {
    if (status === 'loading' || otp.kind === 'verifying') return
    const timer = window.setTimeout(() => setWaited(true), 400)
    return () => window.clearTimeout(timer)
  }, [status, otp.kind])

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await updatePassword(values.password)
      toast.success('Password updated', 'You’re signed in with your new password.')
      navigate('/', { replace: true })
    } catch (error) {
      setFormError(getErrorMessage(error))
    }
  })

  const sessionReady =
    status === 'authenticated' &&
    !legacyCodePending &&
    (otp.kind !== 'verified' || user?.id === otp.userId)

  if (status === 'loading' || otp.kind === 'verifying' || (otp.kind === 'verified' && !sessionReady && !waited)) {
    return (
      <AuthLayout title="Checking your reset link" subtitle="One moment while we verify the link.">
        <HStack justify="center" py="10">
          <Spinner color="teal.500" />
        </HStack>
      </AuthLayout>
    )
  }

  if (otp.kind === 'failed' || !sessionReady) {
    const hint =
      otp.kind === 'failed'
        ? null
        : otp.kind === 'verified'
          ? 'We verified your reset link but could not start a session on this device. Request a fresh link and try again.'
          : legacyCodePending && status === 'authenticated'
            ? `For security, a reset link can only finish in the browser that requested it. You are still signed in as ${
                user?.email ?? 'your current account'
              } — open the newest reset email in this browser, or request a new link below.`
            : 'This password reset link is invalid or has expired. Request a fresh one and open the newest email you receive.'
    return (
      <AuthLayout
        title="This link needs renewing"
        subtitle="Reset links can only be used once and expire after a short time."
        footer={
          <Text>
            <RouterLink to="/auth/sign-in" style={linkStyle}>
              Back to sign in
            </RouterLink>
          </Text>
        }
      >
        <VStack align="stretch" gap="4">
          {otp.kind === 'failed' ? (
            <InlineError>{otp.message}</InlineError>
          ) : (
            <Circle size="14" bg="bg.warning" color="fg.warning" alignSelf="flex-start">
              <ShieldAlert size={26} aria-hidden="true" />
            </Circle>
          )}
          {hint ? (
            <Text color="fg.muted" lineHeight="1.65">
              {hint}
            </Text>
          ) : null}
          <Button asChild colorPalette="teal" size="lg">
            <RouterLink to="/auth/forgot-password">Request a new link</RouterLink>
          </Button>
        </VStack>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Choose a new password" subtitle="Pick something strong that you don’t use anywhere else.">
      <form onSubmit={onSubmit} noValidate>
        <VStack align="stretch" gap="4">
          {formError ? <InlineError>{formError}</InlineError> : null}
          <Field.Root invalid={Boolean(errors.password)} required>
            <Field.Label htmlFor="reset-password">New password</Field.Label>
            <PasswordInput
              id="reset-password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              autoFocus
              {...register('password')}
            />
            <Field.HelperText>Use 8+ characters with at least one letter and one number.</Field.HelperText>
            <Field.ErrorText>{errors.password?.message}</Field.ErrorText>
          </Field.Root>
          <Field.Root invalid={Boolean(errors.confirmPassword)} required>
            <Field.Label htmlFor="reset-confirm">Confirm new password</Field.Label>
            <PasswordInput
              id="reset-confirm"
              autoComplete="new-password"
              placeholder="Type it again"
              {...register('confirmPassword')}
            />
            <Field.ErrorText>{errors.confirmPassword?.message}</Field.ErrorText>
          </Field.Root>
          <Button type="submit" colorPalette="teal" size="lg" w="100%" loading={isSubmitting} loadingText="Updating…">
            Update password
          </Button>
        </VStack>
      </form>
    </AuthLayout>
  )
}

// ---------------------------------------------------------------------------
// Email link verification (`token_hash`) and auth callback landing
// ---------------------------------------------------------------------------

const EMAIL_OTP_TYPES = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'] as const

type EmailOtpState =
  | { kind: 'none' }
  | { kind: 'verifying'; tokenHash: string; type: EmailOtpType }
  | { kind: 'verified'; userId: string }
  | { kind: 'failed'; message: string }

function parseEmailOtpType(value: string | null): EmailOtpType | null {
  return value && (EMAIL_OTP_TYPES as readonly string[]).includes(value) ? (value as EmailOtpType) : null
}

/**
 * Verifies email links that carry `token_hash` + `type` (see the Supabase email
 * templates in the README). The default `{{ .ConfirmationURL }}` link redirects
 * with a PKCE `code` that can only be exchanged by the browser that started
 * the flow. Verifying the token hash directly works on any device and replaces
 * whichever account was already signed in there.
 */
function useEmailOtpLink(): EmailOtpState {
  const [params] = useSearchParams()
  const [state, setState] = useState<EmailOtpState>(() => {
    const tokenHash = params.get('token_hash')
    if (!tokenHash) return { kind: 'none' }
    const type = parseEmailOtpType(params.get('type'))
    if (!type) {
      return { kind: 'failed', message: 'This link is incomplete. Request a fresh email and try again.' }
    }
    return { kind: 'verifying', tokenHash, type }
  })
  const startedRef = useRef(false)

  useEffect(() => {
    if (state.kind !== 'verifying' || startedRef.current) return
    startedRef.current = true
    verifyEmailOtp(state.tokenHash, state.type)
      .then((data) => {
        const userId = data.user?.id ?? data.session?.user.id ?? null
        if (!userId) {
          setState({
            kind: 'failed',
            message: 'We could not sign you in from this link. Request a fresh email and try again.',
          })
          return
        }
        setState({ kind: 'verified', userId })
      })
      .catch((error: unknown) => {
        setState({ kind: 'failed', message: getErrorMessage(error) })
      })
  }, [state])

  return state
}

// ---------------------------------------------------------------------------
// Auth callback (email confirmation / magic link landing)
// ---------------------------------------------------------------------------

export function AuthCallbackPage() {
  const { status, user, signOut } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const otp = useEmailOtpLink()
  const [waited, setWaited] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [legacyCodePending, setLegacyCodePending] = useState(() => params.has('code'))
  const handledRef = useRef(false)
  const next = safeNextPath(params.get('next'))
  const errorDescription = params.get('error_description') ?? params.get('error')
  const email = user?.email ?? ''
  const legacyCodeInUrl = params.has('code')

  useEffect(() => {
    if (status === 'loading') return
    const timer = window.setTimeout(() => setWaited(true), 400)
    return () => window.clearTimeout(timer)
  }, [status])

  // A default-template link redirects with `?code=...`. The SDK exchanges that
  // code only when this browser holds the matching PKCE verifier, and removes
  // the param on success. If it is still there, the link was opened somewhere
  // else — do not present whichever account is signed in here as the newly
  // confirmed one.
  useEffect(() => {
    if (!legacyCodeInUrl || otp.kind !== 'none' || status === 'loading') return
    setLegacyCodePending(new URLSearchParams(window.location.search).has('code'))
  }, [legacyCodeInUrl, otp.kind, status])

  const identityMatches = otp.kind !== 'verified' || user?.id === otp.userId

  useEffect(() => {
    if (status !== 'authenticated' || !user) return
    if (otp.kind === 'verifying' || otp.kind === 'failed') return
    if (!identityMatches || legacyCodePending) return
    if (handledRef.current) return
    handledRef.current = true
    const timer = window.setTimeout(() => navigate(next, { replace: true }), 500)
    return () => window.clearTimeout(timer)
  }, [status, user, otp, identityMatches, legacyCodePending, navigate, next])

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
      navigate('/auth/sign-in', { replace: true })
    } catch (error) {
      toast.error('Could not sign out', getErrorMessage(error))
      setSigningOut(false)
    }
  }

  if (errorDescription) {
    return (
      <AuthLayout
        title="That link didn’t work"
        subtitle="It may have expired or already been used."
        footer={
          <Text>
            <RouterLink to="/auth/sign-in" style={linkStyle}>
              Back to sign in
            </RouterLink>
          </Text>
        }
      >
        <VStack align="stretch" gap="4">
          <InlineError>{errorDescription.replace(/\+/g, ' ')}</InlineError>
          <Text color="fg.muted" fontSize="sm" lineHeight="1.6">
            Try signing in with your email and password. If your email isn’t confirmed yet, you can request a new
            confirmation link from the sign-in page.
          </Text>
          <Button asChild colorPalette="teal" size="lg">
            <RouterLink to="/auth/sign-in">Go to sign in</RouterLink>
          </Button>
        </VStack>
      </AuthLayout>
    )
  }

  if (otp.kind === 'verifying') {
    return (
      <AuthLayout title="Confirming your email" subtitle="One moment while we finish signing you in.">
        <HStack justify="center" py="10">
          <Spinner color="teal.500" />
        </HStack>
      </AuthLayout>
    )
  }

  if (otp.kind === 'failed') {
    return (
      <AuthLayout
        title="This link needs renewing"
        subtitle="Confirmation links can only be used once, and they expire."
        footer={
          <Text>
            <RouterLink to="/auth/sign-in" style={linkStyle}>
              Back to sign in
            </RouterLink>
          </Text>
        }
      >
        <VStack align="stretch" gap="4">
          <InlineError>{otp.message}</InlineError>
          <Text color="fg.muted" lineHeight="1.65">
            Open the newest confirmation email on any device, or sign in if your address is already confirmed.
          </Text>
          <Button asChild colorPalette="teal" size="lg">
            <RouterLink to="/auth/sign-in">Go to sign in</RouterLink>
          </Button>
        </VStack>
      </AuthLayout>
    )
  }

  // A default-template link opened in another browser: it can't switch this
  // browser's session, so keep the current account and explain what to do.
  if (otp.kind === 'none' && status === 'authenticated' && user && legacyCodePending) {
    return (
      <AuthLayout
        title="Finish on the sign-in page"
        subtitle="This link can’t switch accounts on this device."
        footer={
          <Text>
            <RouterLink to="/auth/sign-in" style={linkStyle}>
              Back to sign in
            </RouterLink>
          </Text>
        }
      >
        <VStack align="stretch" gap="4">
          <Text color="fg.muted" lineHeight="1.65">
            You’re still signed in as{' '}
            <Text as="span" fontWeight="600" color="fg">
              {email}
            </Text>
            . This confirmation link was opened in a different browser or device from the one where the new account
            was created, so it can’t finish signing in here.
          </Text>
          <Text color="fg.muted" fontSize="sm" lineHeight="1.65">
            If the link was valid, the new address is already confirmed. Sign out, then sign in with the new
            account’s email and password.
          </Text>
          <Button
            colorPalette="teal"
            size="lg"
            loading={signingOut}
            loadingText="Signing out…"
            onClick={() => void handleSignOut()}
          >
            Sign out and continue
          </Button>
          <Button asChild variant="outline" size="lg">
            <RouterLink to="/">Stay signed in as {email}</RouterLink>
          </Button>
        </VStack>
      </AuthLayout>
    )
  }

  if (status === 'authenticated' && user && identityMatches) {
    return (
      <AuthLayout title="You’re confirmed" subtitle="Opening your journal…">
        <HStack justify="center" py="10" gap="3" color="fg.muted">
          <Spinner color="teal.500" />
          <Text fontSize="sm">Taking you to your dashboard</Text>
        </HStack>
      </AuthLayout>
    )
  }

  // Token verified; the auth provider is swapping the session to the verified
  // account (or the previous account just signed out).
  if (otp.kind === 'verified') {
    return (
      <AuthLayout title="Confirming your email" subtitle="One moment while we finish signing you in.">
        <HStack justify="center" py="10">
          <Spinner color="teal.500" />
        </HStack>
      </AuthLayout>
    )
  }

  if (status === 'loading' || !waited) {
    return (
      <AuthLayout title="Confirming your email" subtitle="One moment while we finish signing you in.">
        <HStack justify="center" py="10">
          <Spinner color="teal.500" />
        </HStack>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="This link needs renewing"
      subtitle="Confirmation links can only be used once, and they expire."
      footer={
        <Text>
          <RouterLink to="/auth/sign-in" style={linkStyle}>
            Back to sign in
          </RouterLink>
        </Text>
      }
    >
      <VStack align="stretch" gap="4">
        <Text color="fg.muted" lineHeight="1.65">
          We couldn’t confirm your email from this link. If you opened the link on a different device than the one you
          signed up on, the address may already be confirmed — simply sign in with your email and password.
          Otherwise, request a fresh confirmation email from the sign-in page.
        </Text>
        <Button asChild colorPalette="teal" size="lg">
          <RouterLink to="/auth/sign-in">Go to sign in</RouterLink>
        </Button>
        <Heading as="h2" size="sm" color="fg.muted" fontWeight="500" textAlign="center">
          or{' '}
          <RouterLink to="/auth/sign-up" style={linkStyle}>
            create a new account
          </RouterLink>
        </Heading>
      </VStack>
    </AuthLayout>
  )
}
