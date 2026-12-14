# NearbyPrint

Scan-to-print for copy shops. Based on [imnootan/nearbyprint-web](https://github.com/imnootan/nearbyprint-web) by Nootan Kumar.

## Setup

1. Database: apply `supabase/migrations/` to a Supabase project, and set its URL and publishable key in `src/supabaseClient.ts`.
2. Copy `.env.example` to `.env` and fill it in.
3. In Supabase, enable the Google provider under Authentication, and add `<your site>/shop-panel`, `<your site>/admin` and `http://127.0.0.1:8639/auth/callback` to the redirect list.
4. To be super admin, run in the SQL editor: `insert into public.app_admins values ('you@example.com');`
5. `npm ci && npm run build`, then deploy `dist/`. For the desktop app: `npm run tauri build`.

## Access rules

- Customers can upload a file and queue a job. They cannot list or read jobs, shops or files.
- A shop owner can read only their own shop's jobs and files.
- The `temp_docs` bucket is private.
