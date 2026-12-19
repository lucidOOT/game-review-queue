# Lucid Reviews

The active Vite entry is src/main.jsx and the UI lives in src/live. The project root deploys to Netlify. Old copies of the app in subdirectories are inactive. The older username-only database tables are kept for recovery.

The two build variables are VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. Use only a publishable client key here. The production database is already provisioned. Do not rerun server/schema.sql on it.

## Data flow

TikFinity Desktop → local Node 26 bridge → lucid-live Supabase Edge Function → Supabase Postgres → public board via Realtime. Run one bridge per channel. The host dashboard uses Supabase Auth. Server-side user verification scopes commands to the provisioned owner. The public projection excludes individual votes, private history and provider credentials.

The Node process stores a durable inbox next to run.mjs. Only the streaming PC needs client.json (endpoint and apikey) and bridge.key (a random 256-bit credential). Keep these files private. Stop the bridge by creating stop.flag in its installation directory. A loopback listener prevents multiple copies from accepting the same events. Start the bridge again after a restart. The local feed is trusted as coming from TikFinity on the same machine. It has no cryptographic proof of purchase. Never run untrusted event simulators against the production bridge.

## Development

Run npm install, npm run build and node --test tests/system.test.js. The browser routes are /, /admin, /?stream and /?screen=main, queue, alerts, title, goal, starting, brb, ending or background. The admin tab requires the owner login. The older #admin link also works. Add &kind=follow, gift, priority, command, complete or join to the alerts URL to filter it. The combined scene already includes the alerts. Avoid stacking both.

The Edge Function entry is server/index.ts with server/engine.js. Deploy these together as lucid-live. It validates the signed-in user with Supabase Auth or authenticates the local bridge key independently. Public form submissions can only create website entries. The service-role credential stays in the Edge runtime. Changes to server code do not deploy with Netlify. For a separate project, make a new key, substitute only its SHA-256 digest in the migration, and provision exactly one confirmed admin before applying schema.sql.

Private state stores active entries, recent results and deduplication keys. The journal stores historical gifts and completed or skipped reviews. Admin undo restores the working lineup. The audit archive still shows earlier actions. The public site lists the most recent 40 completed reviews. Automatic priority is controlled in host Settings. Only qualifying final Money Gun events with a matching ID and sender can promote chat entries. Check the gift feed and confirm the rules for your account.
