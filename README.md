# Game Review Live

A public Roblox username review queue with a Supabase-backed admin dashboard.

## Netlify environment variables

Set these in Netlify → Site configuration → Environment variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (Supabase publishable key)

Then deploy with build command `npm run build` and publish directory `dist`.

## Admin setup

1. In Supabase, disable public signups under Authentication → Settings.
2. Create your own admin user from Authentication → Users → Add user.
3. Confirm the user is created, then sign in using the Admin access section.
4. Never put the Supabase service-role/secret key in this project.

The SQL setup must have row-level security enabled and the policies described in the setup instructions.
