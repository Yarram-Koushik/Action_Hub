# ActionHub — Personal Command Center

ActionHub is a personal productivity, job opportunity tracker, smart to-do list, calendar, and Web Push reminder platform designed for desktop and iPhone 15 (PWA).

## Architecture & Tech Stack

- **Framework**: Next.js 16 (App Router, TypeScript, React 19)
- **Styling**: Tailwind CSS v4 (Linear / Things 3-inspired light & dark themes)
- **Database**: PostgreSQL via Drizzle ORM (`src/db/schema.ts`)
  - **Local Zero-Config Persistence**: Embedded persistent PostgreSQL (`@electric-sql/pglite` stored in `./.data/actionhub-pg`) when `DATABASE_URL` is unset.
  - **Production Managed PostgreSQL**: Standard `postgres` driver connecting to Supabase / Neon / Railway via `DATABASE_URL` (`supabase/migrations/0001_init.sql`).
- **Authentication**: Cookie-based HMAC-SHA256 JWT (`jose`) with `bcryptjs` password hashing, isolated Demo Mode sandbox, and personal Shortcut API token.
- **Notifications & Scheduling**:
  - Installable PWA (`src/app/manifest.ts`) + Service Worker (`public/sw.js`)
  - Web Push API with VAPID authentication (`web-push`)
  - Database-backed persistent `reminders` queue with deduplication (`dedupe_key`), snooze/dismiss, overdue follow-ups, and job auto-expiration
  - In-process Node scheduler (`src/instrumentation.ts`), standalone worker (`npm run worker`), and Cron API (`/api/cron/process-reminders`)

## Environment Variables

Copy `.env.example` to `.env.local` (or generate VAPID keys via `npm run vapid:generate`):

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Prod | PostgreSQL connection string (leave blank locally for embedded PGlite) |
| `PGLITE_DATA_DIR` | Optional | Local embedded PostgreSQL path (defaults to `./.data/actionhub-pg`) |
| `AUTH_SECRET` | Yes | 32+ char hex secret for signing HTTP-only session cookies |
| `CRON_SECRET` | Prod | Bearer token protecting `/api/cron/process-reminders` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Yes | VAPID public key for Web Push |
| `VAPID_PRIVATE_KEY` | Yes | VAPID private key for Web Push |
| `VAPID_SUBJECT` | Yes | Contact URI (`mailto:you@example.com`) |
| `NEXT_PUBLIC_APP_TIMEZONE` | Optional | Defaults to `Asia/Kolkata` |

## Local Development

```bash
npm install
npm run vapid:generate   # Put keys into .env.local
npm run dev
```

Open `http://localhost:3000`. Sign up for your personal account or click **Try Demo Mode** to explore sample data in an isolated workspace.

To run the standalone reminder worker separately:

```bash
npm run worker
```

## Production Deployment (Vercel + Supabase / Neon)

1. Create a PostgreSQL database on **Supabase** or **Neon**.
2. Run `supabase/migrations/0001_init.sql` in the SQL Editor (or run `npm run db:push` with `DATABASE_URL` set).
3. Deploy the repository to **Vercel** (HTTPS is required for Web Push on iPhone & desktop).
4. Set all environment variables (`DATABASE_URL`, `AUTH_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_APP_TIMEZONE`).
5. **Scheduler**:
   - Vercel Pro runs `vercel.json` cron (`/api/cron/process-reminders`) every minute.
   - On Vercel Hobby (where built-in crons are limited to 1/day), configure a free external 1-minute HTTP cron (e.g., cron-job.org) calling `GET https://<your-domain>/api/cron/process-reminders` with header `Authorization: Bearer <CRON_SECRET>`.

## iPhone 15 PWA & Push Setup

1. Open your HTTPS ActionHub URL in **Safari** on iPhone 15 (iOS 16.4+).
2. Tap **Share → Add to Home Screen → Add**.
3. Launch **ActionHub from the Home Screen icon**.
4. Open **Settings & Push → Enable Push on This Device → Allow** and tap **Send Test Push**.
5. *Note on iOS behavior*: Web Push notifications obey iPhone Focus modes, Scheduled Summary, and Low Power Mode and do not bypass Silent/DND like native critical alarms.

## iPhone Share Sheet Capture (Apple Shortcut)

Because iOS PWAs cannot reliably register as native Share Sheet targets, go to **Settings & Push** inside ActionHub to copy your personal Shortcut Endpoint and `x-actionhub-token`, then create a 4-step Apple Shortcut (`Show in Share Sheet` → `Get Contents of URL` POST JSON `{"text": "[Shortcut Input]"}`).
