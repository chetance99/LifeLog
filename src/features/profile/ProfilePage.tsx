import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Circle,
  Field,
  Flex,
  Heading,
  HStack,
  IconButton,
  Input,
  NativeSelect,
  Progress,
  Spinner,
  Switch,
  Text,
  Textarea,
  VStack,
} from '@chakra-ui/react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTheme } from 'next-themes'
import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  Download,
  FileArchive,
  Folder,
  FolderOpen,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  UserRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { SignedImage } from '@/components/media/SignedImage'
import { EntityIcon } from '@/components/ui/EntityBits'
import {
  AppDialog,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  InlineError,
  LoadingState,
  PageHeader,
  Pill,
  RouterBox,
  Surface,
} from '@/components/ui/primitives'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/features/auth/AuthProvider'
import { useCategories, useProfile } from '@/hooks/queries'
import { useOnlineStatus } from '@/hooks/useUtility'
import {
  AVATAR_MIME_TYPES,
  CATEGORY_COLOR_CHOICES,
  CATEGORY_ICON_CHOICES,
  CATEGORY_METRIC_LABELS,
  CATEGORY_METRIC_OPTIONS,
} from '@/lib/constants'
import { AVATAR_BUCKET } from '@/lib/env'
import {
  deleteDraft as deleteLocalDraft,
  draftKindLabel,
  draftRoute,
  listDrafts,
  type DraftKind,
} from '@/lib/drafts'
import { validateAvatarFile } from '@/lib/media-validation'
import { invalidateContent, qk } from '@/lib/queryKeys'
import { getErrorMessage } from '@/lib/supabase'
import { formatDate, formatTimestamp, initials } from '@/lib/utils'
import { verifyCurrentPassword } from '@/services/auth'
import { createCategory, deleteCategory, updateCategory } from '@/services/categories'
import {
  deleteAllAccountStorage,
  deleteOwnAccount,
  exportAccountArchive,
  fetchAllMediaForExport,
  type ExportProgress,
} from '@/services/export'
import {
  removeAvatarFile,
  updateProfile,
  uploadAvatarFile,
} from '@/services/profile'
import type {
  Category,
  CategoryMetricKey,
  NotificationPrefs,
  Profile,
  ThemePreference,
} from '@/types/domain'

type TabKey = 'profile' | 'preferences' | 'categories' | 'data'

const TABS: Array<{ key: TabKey; label: string; icon: LucideIcon }> = [
  { key: 'profile', label: 'Profile', icon: UserRound },
  { key: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
  { key: 'categories', label: 'Categories', icon: FolderOpen },
  { key: 'data', label: 'Data & privacy', icon: ShieldCheck },
]

function tabFromParam(value: string | null): TabKey {
  return value === 'preferences' || value === 'categories' || value === 'data' || value === 'profile'
    ? value
    : 'profile'
}

export function ProfilePage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const profileQuery = useProfile()
  const tab = tabFromParam(searchParams.get('tab'))

  function selectTab(next: TabKey) {
    const nextParams = new URLSearchParams(searchParams)
    if (next === 'profile') nextParams.delete('tab')
    else nextParams.set('tab', next)
    setSearchParams(nextParams, { replace: true })
  }

  const header = (
    <PageHeader
      eyebrow="Profile & settings"
      title="Your space, your rules"
      description="Shape how LifeLog looks and feels, organise the categories that matter to you, and stay in control of everything you’ve stored here."
    />
  )

  if (profileQuery.isLoading) {
    return (
      <>
        {header}
        <LoadingState label="Opening your settings…" />
      </>
    )
  }

  if (profileQuery.isError || !profileQuery.data || !user) {
    return (
      <>
        {header}
        <ErrorState
          title="Your profile could not be loaded"
          description={getErrorMessage(profileQuery.error)}
          onRetry={() => void profileQuery.refetch()}
        />
      </>
    )
  }

  const profile = profileQuery.data

  return (
    <>
      {header}

      <Flex
        as="nav"
        aria-label="Settings sections"
        gap="1"
        p="1"
        mb="6"
        bg="bg.muted"
        borderRadius="xl"
        borderWidth="1px"
        borderColor="border.muted"
        w={{ base: '100%', md: 'fit-content' }}
        overflowX="auto"
      >
        {TABS.map((item) => {
          const active = tab === item.key
          const Icon = item.icon
          return (
            <Button
              key={item.key}
              size="sm"
              flex={{ base: '1 0 auto', md: 'initial' }}
              variant={active ? 'solid' : 'ghost'}
              colorPalette={active ? 'teal' : 'gray'}
              borderRadius="lg"
              onClick={() => selectTab(item.key)}
              aria-current={active ? 'page' : undefined}
              whiteSpace="nowrap"
            >
              <Icon size={15} /> {item.label}
            </Button>
          )
        })}
      </Flex>

      {tab === 'profile' ? <ProfileTab profile={profile} email={user.email ?? ''} /> : null}
      {tab === 'preferences' ? <PreferencesTab profile={profile} /> : null}
      {tab === 'categories' ? <CategoriesTab /> : null}
      {tab === 'data' ? <DataPrivacyTab profile={profile} /> : null}
    </>
  )
}

// ---------------------------------------------------------------------------
// Profile tab
// ---------------------------------------------------------------------------

const profileSchema = z.object({
  displayName: z.string().trim().min(1, 'Tell us what to call you.').max(80, 'Keep your name under 80 characters.'),
  bio: z.string().trim().max(600, 'Keep your bio under 600 characters.'),
})

type ProfileValues = z.infer<typeof profileSchema>

function ProfileTab({ profile, email }: { profile: Profile; email: string }) {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const displayName = profile.displayName.trim() || email.split('@')[0] || 'Friend'

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: profile.displayName, bio: profile.bio },
  })

  useEffect(() => {
    reset({ displayName: profile.displayName, bio: profile.bio })
  }, [profile.id, profile.displayName, profile.bio, reset])

  function updateCache(updated: Profile) {
    if (user) queryClient.setQueryData(qk.profile(user.id), updated)
  }

  const saveMutation = useMutation({
    mutationFn: (values: ProfileValues) => updateProfile(user!.id, values),
    onSuccess: (updated, values) => {
      updateCache(updated)
      reset(values)
      toast.success('Profile saved')
    },
    onError: (error) => toast.error('Could not save your profile', getErrorMessage(error)),
  })

  const avatarMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!user) throw new Error('You need to be signed in.')
      const oldPath = profile.avatarPath
      const path = await uploadAvatarFile(user.id, file)
      try {
        const updated = await updateProfile(user.id, { avatarPath: path })
        return { updated, oldPath }
      } catch (error) {
        await removeAvatarFile(path).catch(() => undefined)
        throw error
      }
    },
    onSuccess: async ({ updated, oldPath }) => {
      updateCache(updated)
      setAvatarError(null)
      if (oldPath) await removeAvatarFile(oldPath).catch(() => undefined)
      toast.success('Profile photo updated')
    },
    onError: (error) => {
      setAvatarError(getErrorMessage(error))
      toast.error('Could not update your photo', getErrorMessage(error))
    },
  })

  const removeAvatarMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('You need to be signed in.')
      const oldPath = profile.avatarPath
      const updated = await updateProfile(user.id, { avatarPath: null })
      return { updated, oldPath }
    },
    onSuccess: async ({ updated, oldPath }) => {
      updateCache(updated)
      if (oldPath) await removeAvatarFile(oldPath).catch(() => undefined)
      toast.success('Profile photo removed')
    },
    onError: (error) => toast.error('Could not remove your photo', getErrorMessage(error)),
  })

  function handleAvatarFile(file: File | undefined) {
    if (!file) return
    const validationError = validateAvatarFile(file)
    if (validationError) {
      setAvatarError(validationError)
      toast.error('Photo not accepted', validationError)
      return
    }
    setAvatarError(null)
    avatarMutation.mutate(file)
  }

  const onSubmit = handleSubmit((values) => saveMutation.mutate(values))
  const avatarBusy = avatarMutation.isPending || removeAvatarMutation.isPending

  return (
    <Box
      display="grid"
      gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 0.8fr) minmax(0, 1.4fr)' }}
      gap={{ base: '5', md: '6' }}
      alignItems="start"
    >
      <Surface p={{ base: '5', md: '6' }} textAlign="center">
        <Text fontSize="xs" fontWeight="700" letterSpacing="0.1em" textTransform="uppercase" color="fg.subtle" mb="4">
          Profile photo
        </Text>
        <Box position="relative" w="132px" h="132px" mx="auto" mb="4">
          <Circle size="132px" overflow="hidden" bg="teal.700" color="white" borderWidth="4px" borderColor="bg.panel" boxShadow="card">
            {profile.avatarPath ? (
              <SignedImage path={profile.avatarPath} bucket={AVATAR_BUCKET} alt={`${displayName}’s profile photo`} />
            ) : (
              <Text fontFamily="heading" fontSize="2.6rem" fontWeight="500" aria-hidden="true">
                {initials(displayName)}
              </Text>
            )}
          </Circle>
        </Box>
        <Text fontFamily="heading" fontSize="1.4rem" fontWeight="500" color="fg" lineHeight="1.2">
          {displayName}
        </Text>
        <Text fontSize="sm" color="fg.subtle" mt="1" wordBreak="break-all">
          {email}
        </Text>

        <Input
          ref={avatarInputRef}
          type="file"
          accept={AVATAR_MIME_TYPES.join(',')}
          display="none"
          onChange={(event) => {
            handleAvatarFile(event.target.files?.[0])
            event.target.value = ''
          }}
          aria-label="Choose a profile photo"
        />

        <VStack gap="2" mt="5">
          <Button
            size="sm"
            variant="outline"
            w="100%"
            onClick={() => avatarInputRef.current?.click()}
            loading={avatarMutation.isPending}
            loadingText="Uploading…"
            disabled={!online || avatarBusy}
          >
            <Camera size={15} /> {profile.avatarPath ? 'Change photo' : 'Add a photo'}
          </Button>
          {profile.avatarPath ? (
            <Button
              size="sm"
              variant="ghost"
              color="fg.error"
              _hover={{ bg: 'bg.error' }}
              w="100%"
              onClick={() => removeAvatarMutation.mutate()}
              loading={removeAvatarMutation.isPending}
              disabled={!online || avatarBusy}
            >
              <Trash2 size={14} /> Remove photo
            </Button>
          ) : null}
        </VStack>
        {avatarError ? (
          <Box mt="3" textAlign="left">
            <InlineError>{avatarError}</InlineError>
          </Box>
        ) : null}
        <Text fontSize="xs" color="fg.subtle" mt="4" lineHeight="1.55">
          JPEG, PNG or WebP up to 2 MB. Stored privately — only you can see it.
        </Text>
      </Surface>

      <Surface p={{ base: '5', md: '6' }}>
        <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.5rem" mb="1">
          About you
        </Heading>
        <Text fontSize="sm" color="fg.muted" mb="5" lineHeight="1.6">
          This is just for you — LifeLog has no public profile, so nothing here is shared with anyone else.
        </Text>

        <form onSubmit={onSubmit} noValidate>
          <VStack align="stretch" gap="4">
            <Field.Root invalid={Boolean(errors.displayName)} required>
              <Field.Label htmlFor="profile-name">Display name</Field.Label>
              <Input id="profile-name" autoComplete="name" maxLength={80} {...register('displayName')} />
              <Field.ErrorText>{errors.displayName?.message}</Field.ErrorText>
            </Field.Root>

            <Field.Root invalid={Boolean(errors.bio)}>
              <Field.Label htmlFor="profile-bio">
                A little about you <Text as="span" color="fg.subtle" fontWeight="400">· optional</Text>
              </Field.Label>
              <Textarea
                id="profile-bio"
                rows={4}
                maxLength={600}
                placeholder="What do you want to remember about who you are right now?"
                {...register('bio')}
              />
              <Field.HelperText>Up to 600 characters.</Field.HelperText>
              <Field.ErrorText>{errors.bio?.message}</Field.ErrorText>
            </Field.Root>

            <Field.Root>
              <Field.Label htmlFor="profile-email">Email</Field.Label>
              <Input id="profile-email" value={email} readOnly bg="bg.subtle" color="fg.muted" />
              <Field.HelperText>Used only to sign in and confirm your account.</Field.HelperText>
            </Field.Root>

            <Box borderTopWidth="1px" borderColor="border.muted" pt="3">
              <Text fontSize="xs" color="fg.subtle">
                Member since {formatDate(profile.createdAt, 'MMMM d, yyyy')}
              </Text>
            </Box>

            {!online ? <InlineError>You’re offline. Reconnect to save changes to your profile.</InlineError> : null}

            <Button
              type="submit"
              colorPalette="teal"
              alignSelf="flex-start"
              loading={saveMutation.isPending}
              loadingText="Saving…"
              disabled={!online || !isDirty}
            >
              <Check size={16} /> Save changes
            </Button>
          </VStack>
        </form>
      </Surface>
    </Box>
  )
}

// ---------------------------------------------------------------------------
// Preferences tab
// ---------------------------------------------------------------------------

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; description: string; icon: LucideIcon }> = [
  { value: 'system', label: 'System', description: 'Follow this device’s setting', icon: Monitor },
  { value: 'light', label: 'Light', description: 'Warm ivory and paper', icon: Sun },
  { value: 'dark', label: 'Dark', description: 'Calm evening tones', icon: Moon },
]

const NOTIFICATION_OPTIONS: Array<{
  key: keyof NotificationPrefs
  label: string
  description: string
}> = [
  {
    key: 'badgeAwards',
    label: 'Badge awards',
    description: 'A quiet note inside LifeLog when you unlock a new badge.',
  },
  {
    key: 'goalReminders',
    label: 'Goal reminders',
    description: 'Occasional reminders about active goals nearing their target date.',
  },
  {
    key: 'weeklyRecap',
    label: 'Weekly recap',
    description: 'A short Sunday reflection on what you recorded during the week.',
  },
]

function PreferencesTab({ profile }: { profile: Profile }) {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const { theme, setTheme } = useTheme()
  const [prefs, setPrefs] = useState<NotificationPrefs>(profile.notificationPrefs)

  useEffect(() => {
    setPrefs(profile.notificationPrefs)
  }, [profile.notificationPrefs])

  function updateCache(updated: Profile) {
    if (user) queryClient.setQueryData(qk.profile(user.id), updated)
  }

  const themeMutation = useMutation({
    mutationFn: (next: ThemePreference) => updateProfile(user!.id, { theme: next }),
    onSuccess: (updated) => {
      updateCache(updated)
      toast.success('Appearance updated', 'Your theme preference is saved to your profile.')
    },
    onError: (error) => {
      setTheme(profile.theme)
      toast.error('Could not save your theme', getErrorMessage(error))
    },
  })

  const notificationMutation = useMutation({
    mutationFn: (patch: Partial<NotificationPrefs>) => updateProfile(user!.id, { notificationPrefs: patch }, profile),
    onSuccess: (updated) => {
      updateCache(updated)
    },
    onError: (error, patch) => {
      setPrefs((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(patch).map((key) => [key, profile.notificationPrefs[key as keyof NotificationPrefs]])) }))
      toast.error('Could not save your notification preference', getErrorMessage(error))
    },
  })

  function chooseTheme(next: ThemePreference) {
    if (next === theme || !online || themeMutation.isPending) return
    setTheme(next)
    themeMutation.mutate(next)
  }

  function toggleNotification(key: keyof NotificationPrefs, value: boolean) {
    if (!online || notificationMutation.isPending) return
    setPrefs((prev) => ({ ...prev, [key]: value }))
    notificationMutation.mutate({ [key]: value })
  }

  return (
    <VStack align="stretch" gap={{ base: '5', md: '6' }}>
      <Surface p={{ base: '5', md: '6' }}>
        <HStack gap="2" mb="1">
          <Box color="teal.600" _dark={{ color: 'teal.300' }} display="inline-flex">
            <Palette size={18} aria-hidden="true" />
          </Box>
          <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.5rem">
            Appearance
          </Heading>
        </HStack>
        <Text fontSize="sm" color="fg.muted" mb="5" lineHeight="1.6">
          Pick the mood you feel most at home in. You can also flip between light and dark any time from the theme button
          in the sidebar.
        </Text>

        <Box
          display="grid"
          gridTemplateColumns={{ base: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }}
          gap="3"
          role="radiogroup"
          aria-label="Theme"
        >
          {THEME_OPTIONS.map((option) => {
            const active = theme === option.value
            const Icon = option.icon
            return (
              <Box
                key={option.value}
                as="button"
                role="radio"
                aria-checked={active}
                onClick={() => chooseTheme(option.value)}
                textAlign="left"
                p="4"
                borderRadius="xl"
                borderWidth={active ? '2px' : '1px'}
                borderColor={active ? 'teal.500' : 'border'}
                bg={active ? 'teal.subtle' : 'bg.subtle'}
                position="relative"
                cursor={online ? 'pointer' : 'not-allowed'}
                opacity={!online ? 0.65 : 1}
                transition="border-color 140ms ease, background 140ms ease, transform 140ms ease"
                _hover={online ? { borderColor: active ? 'teal.500' : 'border.emphasized', transform: 'translateY(-1px)' } : undefined}
              >
                <HStack justify="space-between" mb="3">
                  <Circle size="9" bg={active ? 'teal.600' : 'bg.muted'} color={active ? 'white' : 'fg.muted'}>
                    <Icon size={17} aria-hidden="true" />
                  </Circle>
                  {active ? (
                    <Circle size="6" bg="teal.600" color="white">
                      <Check size={13} strokeWidth={3} aria-hidden="true" />
                    </Circle>
                  ) : null}
                </HStack>
                <Text fontWeight="600" fontSize="sm" color="fg">
                  {option.label}
                </Text>
                <Text fontSize="xs" color="fg.muted" mt="0.5">
                  {option.description}
                </Text>
              </Box>
            )
          })}
        </Box>
        {!online ? (
          <Box mt="4">
            <InlineError>You’re offline. Reconnect to change your saved theme preference.</InlineError>
          </Box>
        ) : null}
      </Surface>

      <Surface p={{ base: '5', md: '6' }}>
        <HStack gap="2" mb="1">
          <Box color="orange.500" _dark={{ color: 'orange.300' }} display="inline-flex">
            <Bell size={18} aria-hidden="true" />
          </Box>
          <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.5rem">
            Notifications
          </Heading>
        </HStack>
        <Text fontSize="sm" color="fg.muted" mb="5" lineHeight="1.6">
          LifeLog only shows notifications inside the app — there are no emails, push notifications or messages sent
          anywhere else.
        </Text>

        <VStack align="stretch" gap="0">
          {NOTIFICATION_OPTIONS.map((option, index) => (
            <Flex
              key={option.key}
              align="center"
              justify="space-between"
              gap="4"
              py="4"
              borderBottomWidth={index === NOTIFICATION_OPTIONS.length - 1 ? '0' : '1px'}
              borderColor="border.muted"
            >
              <Box minW="0">
                <Text fontSize="sm" fontWeight="600" color="fg">
                  {option.label}
                </Text>
                <Text fontSize="sm" color="fg.muted" mt="0.5" lineHeight="1.55">
                  {option.description}
                </Text>
              </Box>
              <Switch.Root
                colorPalette="teal"
                size="lg"
                checked={prefs[option.key]}
                onCheckedChange={(details) => toggleNotification(option.key, details.checked)}
                disabled={!online || notificationMutation.isPending}
                aria-label={option.label}
                flexShrink={0}
              >
                <Switch.HiddenInput />
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
              </Switch.Root>
            </Flex>
          ))}
        </VStack>
        {!online ? (
          <Box mt="4">
            <InlineError>You’re offline. Reconnect to change notification preferences.</InlineError>
          </Box>
        ) : null}
      </Surface>
    </VStack>
  )
}

// ---------------------------------------------------------------------------
// Categories tab
// ---------------------------------------------------------------------------

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Give the category a name.').max(40, 'Keep category names under 40 characters.'),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Choose a colour.'),
  icon: z.string().min(1, 'Choose an icon.'),
  metricKey: z
    .string()
    .refine(
      (value) => value === '' || CATEGORY_METRIC_OPTIONS.some((option) => option.value === value),
      'Choose a valid badge metric.',
    ),
})

function CategoriesTab() {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const query = useCategories()
  const categories = useMemo(() => query.data ?? [], [query.data])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)

  const deleteMutation = useMutation({
    mutationFn: (category: Category) => deleteCategory(category.id),
    onSuccess: async (_data, category) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.categories }),
        queryClient.invalidateQueries({ queryKey: qk.templates }),
        invalidateContent(queryClient),
      ])
      setDeleting(null)
      toast.success('Category deleted', `“${category.name}” was removed from your categories.`)
    },
    onError: (error) => {
      setDeleting(null)
      toast.error('Could not delete the category', getErrorMessage(error))
    },
  })

  const custom = categories.filter((category) => !category.isSystem)
  const builtIn = categories.filter((category) => category.isSystem)

  function openCreate() {
    setEditing(null)
    setDialogOpen(true)
  }

  function openEdit(category: Category) {
    setEditing(category)
    setDialogOpen(true)
  }

  return (
    <>
      <VStack align="stretch" gap={{ base: '5', md: '6' }}>
        <Surface p={{ base: '5', md: '5' }}>
          <Flex direction={{ base: 'column', sm: 'row' }} align={{ base: 'stretch', sm: 'center' }} justify="space-between" gap="4">
            <Box>
              <Text fontWeight="600" fontSize="sm" color="fg">
                Categories shape your trophy shelf
              </Text>
              <Text fontSize="sm" color="fg.muted" mt="1" lineHeight="1.6" maxW="620px">
                Every achievement belongs to a category. Your own categories can also feed the reading, fitness, career,
                travel or learning badges — built-in categories are shared by everyone and can’t be changed.
              </Text>
            </Box>
            <Button colorPalette="teal" onClick={openCreate} disabled={!online || !user} flexShrink={0}>
              <Plus size={16} /> New category
            </Button>
          </Flex>
        </Surface>

        {query.isLoading ? (
          <HStack justify="center" py="12" gap="2" color="fg.muted">
            <Spinner size="sm" color="teal.500" />
            <Text fontSize="sm">Loading categories…</Text>
          </HStack>
        ) : query.isError ? (
          <ErrorState
            title="Categories could not be loaded"
            description={getErrorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <>
            <Box>
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.35rem" mb="1">
                Your categories
              </Heading>
              <Text fontSize="sm" color="fg.subtle" mb="3">
                {custom.length === 0
                  ? 'You haven’t added any of your own yet.'
                  : `${custom.length} custom ${custom.length === 1 ? 'category' : 'categories'}`}
              </Text>
              {custom.length === 0 ? (
                <EmptyState
                  icon={Folder}
                  title="Make LifeLog fit your life"
                  description="Create categories for the areas that matter to you — like Creative projects, Community, or Faith — and choose whether they count toward a badge metric."
                  action={
                    <Button colorPalette="teal" size="sm" onClick={openCreate} disabled={!online}>
                      <Plus size={15} /> Create a category
                    </Button>
                  }
                  compact
                />
              ) : (
                <VStack align="stretch" gap="2.5">
                  {custom.map((category) => (
                    <CategoryRow
                      key={category.id}
                      category={category}
                      disabled={!online}
                      onEdit={() => openEdit(category)}
                      onDelete={() => setDeleting(category)}
                    />
                  ))}
                </VStack>
              )}
            </Box>

            <Box>
              <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.35rem" mb="1">
                Built-in categories
              </Heading>
              <Text fontSize="sm" color="fg.subtle" mb="3">
                Ready-made categories that keep badge metrics consistent. Duplicate one as your own if you need a variation.
              </Text>
              <VStack align="stretch" gap="2.5">
                {builtIn.map((category) => (
                  <CategoryRow key={category.id} category={category} onEdit={() => openEdit(category)} onDelete={() => undefined} />
                ))}
              </VStack>
            </Box>
          </>
        )}
      </VStack>

      {dialogOpen ? (
        <CategoryDialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open)
            if (!open) setEditing(null)
          }}
          category={editing}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this category?"
        description={
          deleting
            ? `“${deleting.name}” will be removed. If any achievements still use it, LifeLog will ask you to move them first. Goals that used it will simply become uncategorised.`
            : ''
        }
        confirmLabel="Delete category"
        loading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting)}
      />
    </>
  )
}

function CategoryRow({
  category,
  disabled,
  onEdit,
  onDelete,
}: {
  category: Category
  disabled?: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <Surface p="3.5" boxShadow="none" display="flex" alignItems="center" gap="3.5" position="relative" overflow="hidden">
      <Box position="absolute" left="0" top="0" bottom="0" w="3px" bg={category.color} aria-hidden="true" />
      <EntityIcon icon={category.icon} color={category.color} />
      <Box flex="1" minW="0">
        <HStack gap="2" wrap="wrap">
          <Text fontSize="sm" fontWeight="600" color="fg">
            {category.name}
          </Text>
          {category.isSystem ? (
            <Pill bg="bg.muted" color="fg.subtle">
              Built-in
            </Pill>
          ) : null}
        </HStack>
        <Text fontSize="xs" color="fg.subtle" mt="0.5">
          {category.metricKey ? `Counts toward ${CATEGORY_METRIC_LABELS[category.metricKey]}` : 'Not tied to a badge metric'}
        </Text>
      </Box>
      {category.isSystem ? (
        <Text fontSize="xs" color="fg.subtle" flexShrink={0}>
          Read-only
        </Text>
      ) : (
        <HStack gap="0.5" flexShrink={0}>
          <IconButton
            aria-label={`Edit ${category.name}`}
            title="Edit category"
            size="sm"
            variant="ghost"
            color="fg.subtle"
            onClick={onEdit}
            disabled={disabled}
          >
            <Pencil size={15} />
          </IconButton>
          <IconButton
            aria-label={`Delete ${category.name}`}
            title="Delete category"
            size="sm"
            variant="ghost"
            color="fg.subtle"
            _hover={{ color: 'fg.error', bg: 'bg.error' }}
            onClick={onDelete}
            disabled={disabled}
          >
            <Trash2 size={15} />
          </IconButton>
        </HStack>
      )}
    </Surface>
  )
}

function CategoryDialog({
  open,
  onOpenChange,
  category,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  category: Category | null
}) {
  const { user } = useAuth()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const isEdit = Boolean(category)

  const [name, setName] = useState(category?.name ?? '')
  const [color, setColor] = useState(category?.color ?? CATEGORY_COLOR_CHOICES[0])
  const [icon, setIcon] = useState(category?.icon ?? CATEGORY_ICON_CHOICES[0])
  const [metricKey, setMetricKey] = useState<string>(category?.metricKey ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: async (input: { name: string; color: string; icon: string; metricKey: CategoryMetricKey | null }) => {
      if (!user) throw new Error('You need to be signed in.')
      if (category) {
        return updateCategory(category.id, input)
      }
      return createCategory(user.id, input)
    },
    onSuccess: async (saved) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.categories }),
        queryClient.invalidateQueries({ queryKey: qk.templates }),
        invalidateContent(queryClient),
      ])
      toast.success(isEdit ? 'Category updated' : 'Category created', `“${saved.name}” is ready to use.`)
      onOpenChange(false)
    },
    onError: (error) => setFormError(getErrorMessage(error)),
  })

  function submit() {
    const result = categorySchema.safeParse({ name, color, icon, metricKey })
    if (!result.success) {
      const next: Record<string, string> = {}
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? 'form')
        if (!next[key]) next[key] = issue.message
      }
      setErrors(next)
      return
    }
    setErrors({})
    setFormError(null)
    const metric = metricKey
      ? (CATEGORY_METRIC_OPTIONS.find((option) => option.value === metricKey)?.value ?? null)
      : null
    mutation.mutate({
      name: result.data.name.trim(),
      color: result.data.color,
      icon: result.data.icon,
      metricKey: metric,
    })
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) onOpenChange(next)
      }}
      title={isEdit ? 'Edit category' : 'New category'}
      description={
        isEdit
          ? 'Update how this category looks and whether it counts toward a badge metric.'
          : 'Create a category of your own. It will be available immediately in the achievement wizard and goal forms.'
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            colorPalette="teal"
            onClick={submit}
            loading={mutation.isPending}
            loadingText="Saving…"
            disabled={!online}
          >
            {isEdit ? 'Save category' : 'Create category'}
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="4">
        {formError ? <InlineError>{formError}</InlineError> : null}

        <Field.Root invalid={Boolean(errors.name)} required>
          <Field.Label htmlFor="category-name">Name</Field.Label>
          <Input
            id="category-name"
            value={name}
            maxLength={40}
            placeholder="e.g. Creative projects"
            onChange={(event) => {
              setName(event.target.value)
              if (errors.name) setErrors((prev) => ({ ...prev, name: '' }))
            }}
            autoFocus
          />
          <Field.ErrorText>{errors.name}</Field.ErrorText>
        </Field.Root>

        <Box>
          <Text fontSize="sm" fontWeight="600" mb="2">
            Colour
          </Text>
          <Flex gap="2" wrap="wrap" role="group" aria-label="Category colour">
            {CATEGORY_COLOR_CHOICES.map((choice) => {
              const selected = choice.toLowerCase() === color.toLowerCase()
              return (
                <Box
                  key={choice}
                  as="button"
                  onClick={() => setColor(choice)}
                  aria-label={`Colour ${choice}`}
                  aria-pressed={selected}
                  w="32px"
                  h="32px"
                  borderRadius="full"
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  color="white"
                  style={{ backgroundColor: choice }}
                  borderWidth="2px"
                  borderColor={selected ? 'var(--chakra-colors-fg)' : 'transparent'}
                  outline={selected ? '2px solid var(--chakra-colors-bg-panel)' : undefined}
                  outlineOffset={selected ? '-4px' : undefined}
                  cursor="pointer"
                  transition="transform 120ms ease"
                  _hover={{ transform: 'scale(1.08)' }}
                >
                  {selected ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : null}
                </Box>
              )
            })}
          </Flex>
          {errors.color ? (
            <Text fontSize="xs" color="fg.error" mt="1.5">
              {errors.color}
            </Text>
          ) : null}
        </Box>

        <Box>
          <Text fontSize="sm" fontWeight="600" mb="2">
            Icon
          </Text>
          <Flex gap="2" wrap="wrap" role="group" aria-label="Category icon">
            {CATEGORY_ICON_CHOICES.map((choice) => {
              const selected = choice === icon
              return (
                <Box
                  key={choice}
                  as="button"
                  onClick={() => setIcon(choice)}
                  aria-label={`Icon ${choice.replace(/-/g, ' ')}`}
                  aria-pressed={selected}
                  p="1"
                  borderRadius="xl"
                  borderWidth="2px"
                  borderColor={selected ? 'teal.500' : 'transparent'}
                  bg={selected ? 'teal.subtle' : 'transparent'}
                  cursor="pointer"
                  transition="background 120ms ease, border-color 120ms ease"
                  _hover={{ bg: selected ? 'teal.subtle' : 'bg.subtle' }}
                >
                  <EntityIcon icon={choice} color={color} size="sm" />
                </Box>
              )
            })}
          </Flex>
          {errors.icon ? (
            <Text fontSize="xs" color="fg.error" mt="1.5">
              {errors.icon}
            </Text>
          ) : null}
        </Box>

        <Field.Root invalid={Boolean(errors.metricKey)}>
          <Field.Label htmlFor="category-metric">Badge metric</Field.Label>
          <NativeSelect.Root>
            <NativeSelect.Field
              id="category-metric"
              value={metricKey}
              onChange={(event) => setMetricKey(event.target.value)}
            >
              <option value="">Not tied to a badge metric</option>
              {CATEGORY_METRIC_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
          <Field.HelperText>
            Achievements in this category add their quantity to the chosen metric, which can unlock related badges.
          </Field.HelperText>
          <Field.ErrorText>{errors.metricKey}</Field.ErrorText>
        </Field.Root>

        {!online ? <InlineError>You’re offline. Reconnect to save this category.</InlineError> : null}
      </VStack>
    </AppDialog>
  )
}

// ---------------------------------------------------------------------------
// Data & privacy tab
// ---------------------------------------------------------------------------

function DataPrivacyTab({ profile }: { profile: Profile }) {
  const { user, completeAccountDeletion } = useAuth()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const [includeMedia, setIncludeMedia] = useState(profile.exportIncludeMedia)
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  useEffect(() => {
    setIncludeMedia(profile.exportIncludeMedia)
  }, [profile.exportIncludeMedia])

  const mediaPrefMutation = useMutation({
    mutationFn: (value: boolean) => updateProfile(user!.id, { exportIncludeMedia: value }),
    onSuccess: (updated) => {
      if (user) queryClient.setQueryData(qk.profile(user.id), updated)
    },
    onError: (error) => {
      setIncludeMedia(profile.exportIncludeMedia)
      toast.error('Could not save your export preference', getErrorMessage(error))
    },
  })

  function toggleIncludeMedia(value: boolean) {
    if (!online || mediaPrefMutation.isPending) return
    setIncludeMedia(value)
    mediaPrefMutation.mutate(value)
  }

  const exportMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('You need to be signed in.')
      const media = includeMedia ? await fetchAllMediaForExport() : []
      return exportAccountArchive(profile, {
        includeMedia,
        media,
        onProgress: (progress) => setExportProgress(progress),
      })
    },
    onSuccess: (result) => {
      toast.success(
        'Your archive is ready',
        result.filesIncluded > 0
          ? `Downloaded as a ZIP with ${result.filesIncluded} ${result.filesIncluded === 1 ? 'file' : 'files'}.`
          : 'Downloaded as a ZIP with your records in lifelog-data.json.',
      )
      if (result.failures.length > 0) {
        toast.info(
          'Some media could not be included',
          `${result.failures.length} ${result.failures.length === 1 ? 'file was' : 'files were'} left out. See export-notes.txt inside the archive for details.`,
        )
      }
    },
    onError: (error) => {
      setExportProgress(null)
      toast.error('Export could not be completed', getErrorMessage(error))
    },
  })

  function startExport() {
    if (exportMutation.isPending) return
    if (!online) {
      toast.error('You’re offline', 'Reconnect to export your archive.')
      return
    }
    setExportProgress(null)
    exportMutation.mutate()
  }

  const exportPercent = exportProgress
    ? exportProgress.phase === 'done'
      ? 100
      : exportProgress.phase === 'packaging'
        ? 92
        : exportProgress.phase === 'collecting'
          ? 6
          : exportProgress.total > 0
            ? Math.max(8, Math.round((exportProgress.current / exportProgress.total) * 85))
            : 10
    : 0

  const draftsQuery = useQuery({
    queryKey: ['local-drafts', user?.id ?? 'none'],
    queryFn: () => listDrafts(user!.id),
    enabled: Boolean(user),
  })
  const drafts = draftsQuery.data ?? []

  const deleteDraftMutation = useMutation({
    mutationFn: (input: { kind: DraftKind; draftId: string }) => {
      if (!user) throw new Error('You need to be signed in.')
      return deleteLocalDraft(user.id, input.kind, input.draftId)
    },
    onSuccess: async () => {
      if (user) await queryClient.invalidateQueries({ queryKey: ['local-drafts', user.id] })
      toast.success('Draft discarded')
    },
    onError: (error) => toast.error('Could not discard the draft', getErrorMessage(error)),
  })

  return (
    <>
      <VStack align="stretch" gap={{ base: '5', md: '6' }}>
        {/* Export */}
        <Surface p={{ base: '5', md: '6' }}>
          <HStack gap="2" mb="1">
            <Box color="teal.600" _dark={{ color: 'teal.300' }} display="inline-flex">
              <FileArchive size={18} aria-hidden="true" />
            </Box>
            <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.5rem">
              Export your archive
            </Heading>
          </HStack>
          <Text fontSize="sm" color="fg.muted" mb="5" lineHeight="1.65" maxW="680px">
            Download everything you’ve recorded in LifeLog as a ZIP file. Your archive contains a complete, readable
            <Text as="code" fontSize="0.86em" bg="bg.muted" px="1.5" py="0.5" borderRadius="md" mx="1">
              lifelog-data.json
            </Text>
            with your achievements, journal entries, goals, timeline moments, badges, categories and settings — plus
            your original photos and documents in folders when you include media.
          </Text>

          <Box bg="bg.subtle" borderWidth="1px" borderColor="border.muted" borderRadius="xl" p="4" mb="4">
            <Flex align="center" justify="space-between" gap="4">
              <Box minW="0">
                <Text fontSize="sm" fontWeight="600" color="fg">
                  Include photos and documents
                </Text>
                <Text fontSize="sm" color="fg.muted" mt="0.5" lineHeight="1.55">
                  Every Vault file and your profile photo are packed into the archive. Turn this off for a much smaller
                  download containing only your text records.
                </Text>
              </Box>
              <Switch.Root
                colorPalette="teal"
                size="lg"
                checked={includeMedia}
                onCheckedChange={(details) => toggleIncludeMedia(details.checked)}
                disabled={!online || mediaPrefMutation.isPending}
                aria-label="Include photos and documents in export"
                flexShrink={0}
              >
                <Switch.HiddenInput />
                <Switch.Control>
                  <Switch.Thumb />
                </Switch.Control>
              </Switch.Root>
            </Flex>
          </Box>

          {exportProgress ? (
            <Box
              mb="4"
              p="4"
              borderWidth="1px"
              borderColor={exportProgress.phase === 'done' ? 'teal.200' : 'border'}
              bg={exportProgress.phase === 'done' ? 'teal.subtle' : 'bg.subtle'}
              _dark={{ borderColor: exportProgress.phase === 'done' ? 'teal.800' : 'border' }}
              borderRadius="xl"
              role="status"
              aria-live="polite"
            >
              <Flex justify="space-between" align="baseline" gap="3" mb="2">
                <Text fontSize="sm" fontWeight="600" color="fg">
                  {exportProgress.label}
                </Text>
                <Text fontSize="xs" color="fg.subtle" fontVariantNumeric="tabular-nums" flexShrink={0}>
                  {exportPercent}%
                </Text>
              </Flex>
              <Progress.Root value={exportPercent} size="sm" colorPalette="teal" shape="rounded">
                <Progress.Track bg="bg.muted">
                  <Progress.Range />
                </Progress.Track>
              </Progress.Root>
              {exportProgress.phase === 'media' ? (
                <Text fontSize="xs" color="fg.subtle" mt="2">
                  Large archives can take a few minutes. Keep this tab open until the download begins.
                </Text>
              ) : null}
            </Box>
          ) : null}

          {!online ? (
            <Box mb="4">
              <InlineError>You’re offline. Reconnect to export your archive.</InlineError>
            </Box>
          ) : null}

          <Button
            colorPalette="teal"
            onClick={startExport}
            loading={exportMutation.isPending}
            loadingText="Preparing archive…"
            disabled={!online}
          >
            <Download size={16} /> Export my data
          </Button>
          <Text fontSize="xs" color="fg.subtle" mt="3" lineHeight="1.55">
            The archive is built in your browser and downloaded straight to this device — it never passes through a
            third-party service. Keep it somewhere safe, because it is not encrypted.
          </Text>
        </Surface>

        {/* Drafts */}
        <Surface p={{ base: '5', md: '6' }}>
          <HStack gap="2" mb="1">
            <Box color="orange.500" _dark={{ color: 'orange.300' }} display="inline-flex">
              <Pencil size={18} aria-hidden="true" />
            </Box>
            <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.5rem">
              Unfinished drafts on this device
            </Heading>
          </HStack>
          <Text fontSize="sm" color="fg.muted" mb="4" lineHeight="1.65" maxW="680px">
            New achievements, journal entries, goals and timeline moments are saved as local drafts while you write, even
            offline. Drafts are private to this browser and are wiped when you sign out.
          </Text>

          {draftsQuery.isLoading ? (
            <HStack gap="2" color="fg.muted" py="2">
              <Spinner size="xs" color="teal.500" />
              <Text fontSize="sm">Checking for drafts…</Text>
            </HStack>
          ) : drafts.length === 0 ? (
            <Box bg="bg.subtle" borderWidth="1px" borderColor="border.muted" borderRadius="xl" px="4" py="3.5">
              <Text fontSize="sm" color="fg.subtle" fontStyle="italic">
                No unfinished drafts right now. Anything you start and don’t save will appear here.
              </Text>
            </Box>
          ) : (
            <VStack align="stretch" gap="2.5">
              {drafts.map((draft) => (
                <Flex
                  key={`${draft.kind}:${draft.draftId}`}
                  direction={{ base: 'column', sm: 'row' }}
                  align={{ base: 'stretch', sm: 'center' }}
                  gap="3"
                  px="3.5"
                  py="3"
                  borderRadius="xl"
                  borderWidth="1px"
                  borderColor="border"
                  bg="bg.subtle"
                >
                  <Box flex="1" minW="0">
                    <HStack gap="2" wrap="wrap">
                      <Pill bg="bg.muted" color="fg.muted">
                        {draftKindLabel(draft.kind)}
                      </Pill>
                      <Text fontSize="xs" color="fg.subtle">
                        Saved {formatTimestamp(new Date(draft.updatedAt).toISOString())}
                      </Text>
                    </HStack>
                    <Text fontSize="sm" fontWeight="600" color="fg" mt="1.5" truncate>
                      {draft.title}
                    </Text>
                  </Box>
                  <HStack gap="2" flexShrink={0}>
                    <Button asChild size="xs" variant="outline" colorPalette="teal">
                      <RouterBox to={draftRoute(draft.kind)}>
                        <RotateCcw size={13} /> Resume
                      </RouterBox>
                    </Button>
                    <IconButton
                      aria-label={`Discard draft ${draft.title}`}
                      title="Discard draft"
                      size="xs"
                      variant="ghost"
                      color="fg.subtle"
                      _hover={{ color: 'fg.error', bg: 'bg.error' }}
                      onClick={() => deleteDraftMutation.mutate({ kind: draft.kind, draftId: draft.draftId })}
                      disabled={deleteDraftMutation.isPending}
                    >
                      <Trash2 size={14} />
                    </IconButton>
                  </HStack>
                </Flex>
              ))}
            </VStack>
          )}
        </Surface>

        {/* Danger zone */}
        <Surface p={{ base: '5', md: '6' }} borderColor="border.error" bg="bg.panel">
          <HStack gap="2" mb="1">
            <Box color="fg.error" display="inline-flex">
              <AlertTriangle size={18} aria-hidden="true" />
            </Box>
            <Heading as="h2" fontFamily="heading" fontWeight="500" fontSize="1.5rem" color="fg.error">
              Delete account
            </Heading>
          </HStack>
          <Text fontSize="sm" color="fg.muted" mb="5" lineHeight="1.65" maxW="680px">
            Deleting your account permanently removes your profile, achievements, journal entries, goals, timeline
            moments, badges, Vault files and profile photo. There is no undo and no recovery period — if you might want
            your story later, export it first.
          </Text>
          <Button variant="outline" colorPalette="red" onClick={() => setDeleteOpen(true)} disabled={!online}>
            <Trash2 size={15} /> Delete my account…
          </Button>
          {!online ? (
            <Text fontSize="xs" color="fg.subtle" mt="2">
              Reconnect to delete your account.
            </Text>
          ) : null}
        </Surface>
      </VStack>

      {deleteOpen ? (
        <DeleteAccountDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          email={user?.email ?? ''}
          onDeleted={async () => {
            await completeAccountDeletion()
            toast.success('Account deleted', 'Everything you stored in LifeLog has been removed. Take care of yourself.')
            navigate('/auth/sign-in', { replace: true })
          }}
        />
      ) : null}
    </>
  )
}

function DeleteAccountDialog({
  open,
  onOpenChange,
  email,
  onDeleted,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  email: string
  onDeleted: () => Promise<void>
}) {
  const online = useOnlineStatus()
  const { user } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [stage, setStage] = useState('')

  const mutation = useMutation({
    mutationFn: async () => {
      const userId = user?.id
      if (!email || !userId) throw new Error('Your session could not be confirmed. Sign in again and retry.')
      if (!password) throw new Error('Enter your password to confirm it’s you.')
      if (confirmation.trim() !== 'DELETE') throw new Error('Type DELETE exactly to confirm.')

      setStage('Confirming your password…')
      await verifyCurrentPassword(email, password)

      // Storage objects are owner-scoped, so they must be removed while the
      // session is still valid; the RPC then deletes the account and every row.
      setStage('Removing your photos and documents…')
      await deleteAllAccountStorage(userId)

      setStage('Deleting your account and records…')
      await deleteOwnAccount()
    },
    onSuccess: async () => {
      await onDeleted()
    },
    onError: (err) => {
      setStage('')
      setError(getErrorMessage(err))
    },
  })

  function submit() {
    setError(null)
    if (!password) {
      setError('Enter your password to confirm it’s you.')
      return
    }
    if (confirmation.trim() !== 'DELETE') {
      setError('Type DELETE exactly to confirm.')
      return
    }
    mutation.mutate()
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) onOpenChange(next)
      }}
      title="Delete your account permanently?"
      description="This deletes everything in LifeLog and cannot be undone. Your Vault files and profile photo are removed from storage first, then your account and all records are deleted."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Keep my account
          </Button>
          <Button
            colorPalette="red"
            onClick={submit}
            loading={mutation.isPending}
            loadingText={stage || 'Deleting…'}
            disabled={!online || mutation.isPending}
          >
            <Trash2 size={15} /> Delete everything
          </Button>
        </>
      }
    >
      <VStack align="stretch" gap="4">
        {!online ? <InlineError>You’re offline. Reconnect to delete your account.</InlineError> : null}
        {error ? <InlineError>{error}</InlineError> : null}

        <Box bg="bg.error" borderWidth="1px" borderColor="border.error" borderRadius="xl" p="3.5">
          <Text fontSize="sm" fontWeight="600" color="fg.error" mb="1">
            Everything will be removed
          </Text>
          <Text fontSize="sm" color="fg.muted" lineHeight="1.6">
            Achievements, journal entries, goals and their history, timeline moments, badges, custom categories,
            collections, Vault files and your profile photo. You will be signed out immediately.
          </Text>
        </Box>

        <Field.Root required>
          <Field.Label htmlFor="delete-account-email">Account email</Field.Label>
          <Input id="delete-account-email" value={email} readOnly bg="bg.subtle" color="fg.muted" />
        </Field.Root>

        <Field.Root required>
          <Field.Label htmlFor="delete-account-password">Re-enter your password</Field.Label>
          <Input
            id="delete-account-password"
            type="password"
            autoComplete="current-password"
            placeholder="Your current password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              if (error) setError(null)
            }}
            disabled={mutation.isPending}
            autoFocus
          />
        </Field.Root>

        <Field.Root required>
          <Field.Label htmlFor="delete-account-confirm">
            Type <Text as="span" fontWeight="700" color="fg.error">DELETE</Text> to confirm
          </Field.Label>
          <Input
            id="delete-account-confirm"
            autoComplete="off"
            placeholder="DELETE"
            value={confirmation}
            onChange={(event) => {
              setConfirmation(event.target.value)
              if (error) setError(null)
            }}
            disabled={mutation.isPending}
          />
        </Field.Root>

        {mutation.isPending && stage ? (
          <HStack gap="2.5" color="fg.muted">
            <Spinner size="xs" color="red.500" />
            <Text fontSize="sm">{stage}</Text>
          </HStack>
        ) : null}
      </VStack>
    </AppDialog>
  )
}
