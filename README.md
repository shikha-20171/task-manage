# TaskFlow

TaskFlow is a simple task management web application built for the requested stack:

- Frontend: Next.js + TypeScript
- Backend: Flask
- Database/Auth: Supabase
- Login: Google OAuth 2.0 through Supabase Auth
- Email: Gmail SMTP notifications
- Deployment target: Vercel + Supabase, with optional Render backend config included

## Features

- Sign in or create an account with a Gmail address
- Create tasks with title and description
- Assign tasks to other registered users
- View tasks created by you or assigned to you
- Mark tasks as completed
- Send Gmail notifications when a task is created and when it is completed

## Architecture

The application is organized as a single repository with a frontend and backend deployed together:

- `src/app` and `src/components`: Next.js App Router frontend
- `backend/`: Flask application with auth verification, task APIs, and Gmail notification logic
- `api/index.py`: Vercel Python serverless entrypoint that exposes the Flask app
- `migrations/0001_init.sql`: Supabase SQL migration for profiles, tasks, triggers, and RLS

### Request flow

1. The user signs in with Google via Supabase Auth from the Next.js frontend.
2. Supabase creates an `auth.users` record and the SQL trigger mirrors it into `public.profiles`.
3. The frontend sends the Supabase access token to Flask in the `Authorization` header.
4. Flask verifies the JWT using Supabase JWKS, performs task operations with the service role key, and sends Gmail SMTP notifications.
5. Supabase persists tasks in Postgres and powers the user directory.

## Environment variables

Copy `.env.example` to `.env.local` for frontend work and to `.env` for backend/local Flask work.

Required values:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_API_BASE_URL`
- `NEXT_PUBLIC_SITE_URL`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_JWKS_URL`
- `SUPABASE_ISSUER`
- `SUPABASE_JWT_AUDIENCE`
- `FRONTEND_ORIGIN`
- `GMAIL_SMTP_USER`
- `GMAIL_SMTP_APP_PASSWORD`

## Local development

### 1. Install dependencies

```bash
npm install
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Configure Supabase

1. Create a Supabase project.
2. In the Supabase SQL editor, run `migrations/0001_init.sql`.
3. In Supabase Auth, enable Google provider.
4. In Google Cloud Console, configure the OAuth consent screen and add the Supabase callback URL:
   `https://<your-project-ref>.supabase.co/auth/v1/callback`

### 3. Configure Gmail

1. Enable 2-Step Verification on the Gmail account that will send notifications.
2. Generate a Gmail App Password.
3. Place that value into `GMAIL_SMTP_APP_PASSWORD`.

### 4. Run the app

Frontend:

```bash
npm run dev
```

Backend:

```bash
source .venv/bin/activate
npm run backend:dev
```

## Deployment

### Vercel

1. Import the repository into Vercel.
2. Add all variables from `.env.example` in the Vercel project settings.
3. Set `NEXT_PUBLIC_API_BASE_URL` to an empty string for same-origin API calls on Vercel.
4. Deploy.

### Render

If you prefer the frontend/backend split requested in the assignment, `render.yaml` is included for deploying Flask separately on Render. In that case:

1. Create a Render Blueprint from this repository.
2. Set the backend secrets listed in `.env.example`.
3. Point `NEXT_PUBLIC_API_BASE_URL` in Vercel to the Render API URL.

### Supabase

1. Apply the SQL migration.
2. Enable Google OAuth provider.
3. Add your Vercel production domain to the allowed redirect URLs in Supabase Auth.

## Notes

- Gmail notifications are intentionally handled in Flask so task events stay centralized in the backend.
- Supabase Auth is used for the OAuth flow because it keeps account creation and session issuance aligned with the database.
- `NEXT_PUBLIC_API_BASE_URL` should be `http://127.0.0.1:5000` locally and blank in production on Vercel.
