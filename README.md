# The Memory World

## Supabase
1. Create a project, then run `supabase/schema.sql` in the SQL Editor.
2. Authentication > Users: add your own user (email and password).
3. Authentication settings: turn off new user sign-ups.
4. Copy the project URL and anon key.

## Run locally
    cp .env.example .env   # fill in both values
    npm install
    npm run dev
`/` is the creator dashboard; `/w/<id>` is a recipient's world.

## Deploy on Vercel
1. Push this folder to GitHub and import it in Vercel (preset: Vite).
2. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY as environment variables.
3. Deploy. Create a world on the live site so the copied link uses your live domain.

## Privacy
Anyone with a world's link can view it. Photo and audio files are in a public bucket under random names, so anyone with a file's address can open it.
