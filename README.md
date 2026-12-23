# LifeLog — Personal Achievement Journal

LifeLog is a private, installable journal for the things you've done and the things you're working toward. Record achievements with a guided wizard, reflect in a rich-text journal, keep future goals and milestones, store private photos and documents in a Memory Vault, and watch everything come together on a chronological timeline, a badge shelf and an insights page.

Every entry is **owner-only**. There are no public profiles, no share links and no mock user data: a new account starts completely empty and only fills up with what you record.

---

## Highlights

- **Dashboard** — greeting, totals, streaks, recent achievements and journal entries, active goals, upcoming due dates and recent milestones.
- **Achievements** — full CRUD with a 4-step guided wizard (pick a template or start from scratch), quantity, cover photo, linked memories, pinning, filters and search.
- **Badges** — automatic awards computed by Postgres triggers (reading, fitness, career, travel, learning, journaling, goal completion, totals) plus custom badges with your own metric and threshold. Earned badges are permanent.
- **Timeline** — achievements, journal entries and life events/milestones in one thread, grouped by year, with search, type/category/pinned filters, pinning and historical entries.
- **Journal** — TipTap rich-text editor (headings, lists, quotes, code, links), photos, tags, linked achievements, cover photo, pinning.
- **Goals** — target dates, milestones, progress check-ins with history, manual progress when there are no milestones, archiving, and one-click conversion of a completed goal into an achievement.
- **Memory Vault** — private photo/document library with collections, captions, taken-on dates, search and filters, direct multi-file uploads with per-file progress, and links to achievements, journal entries and timeline events.
- **Insights** — 12-month activity charts, achievements per year, category breakdown, goal completion, journal streaks, life-event mix and badge progress.
- **Profile & Settings** — display name, bio, avatar, light/dark/system theme, in-app notification preferences, custom categories, full data export (JSON + optional media as a zip), local draft management and permanent account deletion.
- **Refined editorial design** — warm ivory / evergreen palette, Newsreader headings with DM Sans body text, light and dark themes, responsive from phones to wide desktops.
- **PWA** — installable app shell with offline navigation, local drafts stored in IndexedDB (including selected photos), and no caching of private Supabase data.

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19, TypeScript, Vite, Chakra UI v3, next-themes |
| Routing / state | React Router, TanStack Query, Zustand, React Hook Form + Zod |
| Backend | Supabase (Postgres, Auth, Storage) accessed directly from the browser |
| Editor / charts | TipTap, Recharts |
| PWA / offline | vite-plugin-pwa (Workbox), IndexedDB via `idb` |
| Tests | Vitest, Testing Library, fake-indexeddb |

There is no separate backend. Security is enforced by Postgres row-level security and Storage policies, so the app only ever needs the Supabase URL and **publishable (anon) key**.

---

## Getting started

### Prerequisites

- Node.js 20.19+ (developed on Node 24)
- npm 10+
- A Supabase project (cloud). The Supabase CLI and Docker are optional.

### 1. Install dependencies

```bash
npm install
```

### 2. Create a Supabase project

Create an empty project at [supabase.com](https://supabase.com). Nothing else needs to be enabled by hand: the migrations create tables, triggers, functions, RLS policies and both Storage buckets.

### 3. Apply the migrations

Run the five SQL files in `supabase/migrations` **in order**:

1. `202612220001_schema.sql` — tables, indexes, constraints, the `timeline_items` view (`security_invoker = true`)
2. `202612220002_functions.sql` — profile creation trigger, badge engine, goal RPCs, account deletion RPC
3. `202612220003_rls.sql` — owner-only row-level security on every table
4. `202612220004_storage.sql` — private `lifelog-media` and `lifelog-avatars` buckets and their policies
5. `202612220005_seed.sql` — system categories, achievement templates and badge definitions (configuration only, never user data)

Pick whichever method you prefer:

- **SQL editor:** open each file in the Supabase dashboard (SQL Editor → New query), paste its contents and run it, in the order above.
- **Supabase CLI:**

  ```bash
  supabase link --project-ref <your-project-ref>
  supabase db push
  ```

### 4. Configure authentication

In the Supabase dashboard under **Authentication**:

- **Providers → Email:** keep Email enabled and turn on **Confirm email** so new accounts verify their address before signing in.
- **SMTP Settings:** configure your own SMTP provider (for example Brevo, Resend, SendGrid or Mailgun). Supabase's built-in sender is for testing only — it is rate-limited and not meant for arbitrary recipients. Without custom SMTP, confirmation and reset emails usually never arrive.
- **URL Configuration:**
  - Site URL: `http://localhost:5173` for local development (your production URL when deployed)
  - Redirect URLs — add each of these for every origin you use (localhost and production):
    - `https://your-app.example/auth/callback` (email confirmation)
    - `https://your-app.example/auth/reset-password` (password reset)
- **Emails → Confirm signup / Reset password:** replace the `{{ .ConfirmationURL }}` link with a token-hash link:
  - Confirm signup: `https://your-app.example/auth/callback?token_hash={{ .TokenHash }}&type=signup`
  - Reset password: `https://your-app.example/auth/reset-password?token_hash={{ .TokenHash }}&type=recovery`

  This matters when the email is opened on a different device (or while another account is signed in there). The default link redirects with a PKCE `code` that can only be exchanged by the browser that requested the email, so on any other device the app would keep showing whichever account was already signed in. The app instead verifies `token_hash` links directly with `verifyOtp`, works on any device, and switches that device to the newly confirmed/reset account (clearing the previous account's cached data and local drafts). Old-style `code` links still work in the browser that requested them; if opened elsewhere while another account is signed in, the app explains the situation instead of showing the wrong account.

Use your production app URL in the email templates; the app handles base paths (for example `https://chetance99.github.io/LifeLog/auth/callback`) automatically.

No database trigger for users needs to be created manually — `on_auth_user_created` inserts a `profiles` row with sensible defaults.

### 5. Environment variables

Copy `.env.example` to `.env.local` and fill in the two values from **Project Settings → API**:

```bash
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

- Use the **publishable** key (`sb_publishable_…`); the legacy `anon` key also works if you set it as `VITE_SUPABASE_PUBLISHABLE_KEY` or `VITE_SUPABASE_ANON_KEY`.
- **Never** put the `service_role` / secret key in the frontend. The app does not need it.
- Variables are read at build time, so restart `npm run dev` (or rebuild) after changing `.env.local`.

If the variables are missing or invalid, the app shows a setup screen with these steps instead of the sign-in form.

### 6. Run it

```bash
npm run dev
```

Open the printed URL (default `http://localhost:5173`), create an account, confirm your email and sign in.

---

## Available scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check (`tsc -b`) and build the production bundle with the service worker |
| `npm run preview` | Serve the production build locally (use this to try install/offline behaviour) |
| `npm run typecheck` | TypeScript project build check only |
| `npm run lint` | Oxlint |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Run Vitest in watch mode |

---

## How it works

### Security model

- **Owner-only data.** Every user-owned table has row-level security with `auth.uid() = user_id` checks for select/insert/update/delete. System rows (categories, templates, badge definitions) are read-only to clients; writes happen only through `security definer` functions or triggers.
- **Private Storage.** Both buckets are private. Policies restrict objects to a top-level folder named after the user's id (`<uid>/…`). Media is displayed through short-lived signed URLs (15 minutes) that are refreshed on demand, never public links.
- **Privileged logic stays in the database.** Badge evaluation, profile creation, goal progress/history/conversion and account deletion run in `security definer` functions with `search_path` pinned and execute rights revoked from `anon`/`public` as appropriate.
- **Account deletion.** From Profile → Data you must re-enter your password (re-verified with Supabase Auth) and type `DELETE`. The client then removes your Storage objects while the session is still valid, calls `delete_own_account()` to remove the `auth.users` row (cascading through all tables), and clears local caches and drafts.
- **Sign-out hygiene.** Signing out or switching accounts clears the TanStack Query cache, private Cache Storage entries and the signed-in user's IndexedDB drafts.

### Badges

Badge definitions carry a `metric_key` and `threshold`; category metrics and achievement quantities feed reading, fitness, career, travel and learning counts. Triggers on achievements, goals, journal entries, timeline events and user badges recompute progress and insert new `user_badges` rows when a threshold is crossed. Badges are never revoked when the underlying content is later edited or deleted. The Badges page queries everything through the `get_badge_catalog()` RPC.

### Goals

- Checklist goals: ticking milestones calls `set_milestone_completed`, which completes/uncompletes the milestone, records progress history and recalculates progress.
- Open-ended goals: a progress slider calls `set_goal_progress` with an optional note.
- Completing, reopening and archiving go through `complete_goal`, `reopen_goal` and `set_goal_archived`.
- `convert_goal_to_achievement` turns a completed goal into an achievement (once), links the two records and awards any newly earned badges.

### Local drafts and offline use

- New achievements, journal entries, goals and timeline events autosave their form state to IndexedDB `lifelog-local` (keyed per user), including picked files. Drafts are offered back with **Resume / Discard** the next time the editor opens; a blank form can never overwrite a saved draft.
- A draft is removed automatically once the entry is saved to Supabase, or when you discard it, sign out, delete your account, or clear it from **Profile → Data → Local drafts**.
- The service worker precaches the app shell (HTML, JS, CSS, fonts, icons) so navigation and the UI keep working offline. **No Supabase API responses, signed media URLs or private files are ever cached** — while offline you can keep writing drafts, but saving to your journal requires a connection. The UI shows an offline notice and disables save actions.
- The PWA uses `registerType: 'prompt'`: when a new version is available, a toast lets you reload to update.

### Installing the app

- The login and sign-up screens show a **Download the LifeLog app** link for first-time visitors (hidden once installed, or after the visitor dismisses it — remembered in `localStorage`).
- On Android Chrome / Edge / Samsung Internet the link triggers the browser's native install prompt via the captured `beforeinstallprompt` event. On browsers without that event (iOS Safari, Firefox and most desktops) it opens short, platform-specific instructions (Share → Add to Home Screen on iPhone; browser menu → Install app / Add to Home screen elsewhere).
- Installed launches (`display-mode: standalone`, iOS `navigator.standalone`) and the `appinstalled` event hide the link automatically. The `beforeinstallprompt` listener is registered in `main.tsx` before React renders so the event is never missed.

### Export

**Profile → Data → Export** builds an archive in the browser: a JSON file containing every table you own plus (optionally) your Vault files and avatar, zipped with `client-zip`. Media is fetched directly from private Storage using your session.

---

## Routes

| Path | Description |
| --- | --- |
| `/` | Dashboard |
| `/timeline` | Timeline (`?event=<id>` opens a life event, `?new=1` opens the new-event dialog) |
| `/achievements` | Achievements list; **Badges** tab |
| `/achievements/new`, `/achievements/:id/edit` | Guided achievement wizard |
| `/achievements/:id` | Achievement detail |
| `/badges` | Badge shelf (also reachable from Achievements) |
| `/journal`, `/journal/new`, `/journal/:id`, `/journal/:id/edit` | Journal list, editor, entry |
| `/goals`, `/goals/:id` | Goals list (`?new=1` opens the create dialog) and goal detail |
| `/vault` | Memory Vault (`?upload=1` opens the upload dialog) |
| `/insights` | Insights |
| `/profile` | Profile, preferences, categories and data (`?tab=profile\|preferences\|categories\|data`) |
| `/auth/sign-in`, `/auth/sign-up`, `/auth/forgot-password` | Signed-out auth screens |
| `/auth/callback`, `/auth/reset-password` | Email confirmation landing and password reset |
| `*` | Not found |

Signed-out visitors to private routes are redirected to `/auth/sign-in?next=…` and returned to the requested page after signing in.

---

## Project structure

```
src/
  app/          Providers (Chakra, next-themes, TanStack Query, Auth, toasters, PWA manager)
  components/   Layout shell, UI primitives, media picker, signed images, charts helpers
  features/     Page modules by domain (auth, dashboard, achievements, badges, timeline,
                journal, goals, vault, insights, profile, setup, quick-add, not-found)
  hooks/        Query hooks, useLocalDraft, small utilities
  lib/          Supabase client, env, constants, zod-ish helpers, IndexedDB drafts, query keys
  services/     Data access: camelCase domain mapping over Supabase queries and RPCs
  styles/       Global CSS (editor typography, animations, print-friendly bits)
  test/         Vitest setup
  types/        Domain types
supabase/
  migrations/   Five ordered SQL migrations
```

Domain objects in TypeScript are camelCase; database rows are snake_case and mapped in `src/services`.

---

## Testing

```bash
npm test
```

Unit tests cover date/text helpers, media validation rules, the IndexedDB draft store, the draft autosave hook, the Insights calculations, email-link verification and the app-download prompt.

The following flows require a live Supabase project and are worth checking after applying the migrations:

1. Sign up → confirmation email → `/auth/callback` → signed in with a new empty profile.
2. Forgot password → email link → `/auth/reset-password` → new password works.
3. Create/edit/delete an achievement, journal entry, goal and timeline event; upload and view media; confirm signed URLs load and the private buckets refuse unauthenticated access.
4. Cross-account access: sign in as a second account and confirm the first account's rows and files are invisible.
5. Badge triggers (e.g. a reading achievement with a large quantity) and goal conversion.
6. Export archive, then account deletion (re-check the buckets and `auth.users` are empty).
7. `npm run build && npm run preview` → install the PWA, go offline, navigate the shell and resume a draft.

---

## Deployment

LifeLog is a static SPA deployed from this repository to **GitHub Pages**.

- **Live app:** <https://chetance99.github.io/LifeLog/>
- **CI** (`.github/workflows/ci.yml`): runs on every push to `main` and every pull request — installs dependencies, type-checks, lints, runs the unit tests and builds the production bundle.
- **Deploy** (`.github/workflows/deploy.yml`): runs on every push to `main` (or manually from *Actions → Deploy to GitHub Pages → Run workflow*) — builds with `VITE_BASE_PATH=/LifeLog/`, copies `index.html` to `404.html` as the SPA fallback and publishes `dist/` to GitHub Pages.

The two browser-safe Supabase build values are stored as repository Actions **variables** (*Settings → Secrets and variables → Actions → Variables*):

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | your Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | your publishable key (`sb_publishable_…`) |

Everything prefixed with `VITE_` is compiled into the public bundle, so **never** put a `service_role` / secret key in these variables or anywhere in the frontend.

### Deploying under a sub-path

GitHub Pages project sites live at `https://<user>.github.io/<repo>/`. Setting `VITE_BASE_PATH=/<repo>/` at build time (default `/`) drives Vite's asset URLs, the PWA manifest `scope` / `start_url` / icons / shortcuts, React Router's `basename` and the Supabase auth redirect URLs. For local development, previews and root/custom-domain hosting, leave it unset.

### Android app (PWABuilder Trusted Web Activity)

The Android APK built from this PWA with [PWABuilder](https://www.pwabuilder.com/) is a Trusted Web Activity. To open full-screen (without the browser address bar at the top) Android verifies the app against a Digital Asset Links file served from the **origin root**, not from `/LifeLog/`:

- `https://chetance99.github.io/.well-known/assetlinks.json`
- Maintained in the separate root site repository [`chetance99/chetance99.github.io`](https://github.com/chetance99/chetance99.github.io) (`site/.well-known/assetlinks.json`), because GitHub only serves root-origin files from the `<user>.github.io` repository.
- Package name: `io.github.chetance99.twa`
- Signing certificate SHA-256: `32:C0:F7:22:5E:A0:0A:DB:42:92:71:E0:85:57:76:1E:0F:06:B9:F4:6B:52:B3:33:80:D8:6E:F2:9C:25:40:10` (the `signing.keystore` PWABuilder generated for this package; keep it safe).

If the app is re-signed with a different key, replace the fingerprint in that root repository's `assetlinks.json` with the new SHA-256 fingerprint from PWABuilder, then reinstall the APK on the phone. Verify the association at any time with Google's Digital Asset Links API:

```text
https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https%3A%2F%2Fchetance99.github.io&relation=delegate_permission%2Fcommon.handle_all_urls
```

### Supabase Auth settings for production

After the first deploy, configure the following in the Supabase Dashboard.

**Authentication → URL Configuration**

- **Site URL:** `https://chetance99.github.io/LifeLog/`
- **Redirect URLs:**
  - `https://chetance99.github.io/LifeLog/auth/callback`
  - `https://chetance99.github.io/LifeLog/auth/reset-password`

Keep the localhost entries for local development. When previewing a Pages-style build locally (`npm run build && npm run preview` with `VITE_BASE_PATH=/LifeLog/`), the app is served at `http://localhost:4173/LifeLog/`.

**Project Settings → Authentication → SMTP Settings**

- Enable **Custom SMTP** with your provider's host, port, username, password (SMTP key/API key, not your account password) and a verified sender address. Supabase's built-in SMTP is testing-only: it is heavily rate-limited and does not reliably deliver to arbitrary recipients.

**Authentication → Emails**

Replace the default `{{ .ConfirmationURL }}` link in both templates with a token-hash link so emails work on any device, even if another account is already signed in there:

- **Confirm signup:** `https://chetance99.github.io/LifeLog/auth/callback?token_hash={{ .TokenHash }}&type=signup`
- **Reset password:** `https://chetance99.github.io/LifeLog/auth/reset-password?token_hash={{ .TokenHash }}&type=recovery`

Example: change `<a href="{{ .ConfirmationURL }}">Confirm your mail</a>` so the `href` uses the URL above. Password sign-in works without these changes, but confirmation and reset links will not work reliably across devices until the templates use `token_hash`. After updating the template, request a fresh email — links already sent keep their old format.

### Other static hosts

Any static host works (Vercel, Netlify, Cloudflare Pages, etc.) with `VITE_BASE_PATH` unset:

1. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the host's build environment.
2. Build with `npm run build` and publish `dist/`.
3. Configure an SPA fallback so every route serves `index.html` (e.g. Netlify `_redirects` with `/* /index.html 200`, or Vercel rewrites).
4. Serve over HTTPS (required for service workers and installation).
5. Add the production origin (and `/auth/callback`, `/auth/reset-password` redirect URLs) to Supabase **Auth → URL Configuration**.

### Notes and limits

- LifeLog v1 is single-user and private by design: there is no sharing, no public profile and no social sign-in.
- Push notifications and email digests are not sent; notification preferences only control in-app hints.
- Re-verifying your password before deletion uses a fresh password sign-in; if your Supabase project has CAPTCHA enabled for sign-in, disable it for the password-verification flow or confirm the challenge renders as expected.
- Deleting an account removes Storage objects from the browser before calling the deletion RPC. If the tab is closed mid-way, retry the deletion after signing back in.

## Security checklist before going live

- [ ] Migrations 1–5 applied in order on the production project.
- [ ] Only the publishable/anon key is present in the built bundle (search `dist/` for `service_role` — there should be none).
- [ ] Email confirmation enabled; redirect allow-list contains only your app origins.
- [ ] Both buckets are private (Storage → Policies).
- [ ] RLS enabled on every table in `public` (Table Editor → RLS).
- [ ] Two test accounts cannot see each other's rows or files.
