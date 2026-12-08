# RankPilot SEO — Bulk Google Rank Checker

A multi-user starter SaaS for tracking a domain across Google's top 100 organic results.

## Stack
- Frontend: Next.js App Router, React, JavaScript, Tailwind CSS
- API: Node.js, Express, Mongoose
- Jobs: Redis + BullMQ
- SERP providers: DataForSEO and SerpApi adapters
- Auth: JWT (HTTP-only cookie)
- Import/export: CSV/Excel upload and CSV export

## Important
This project uses an official SERP data provider. It does **not** scrape Google HTML.
A top-100 request may cost more than a top-10 request; check provider pricing and limits.
The provider adapters are starter integrations. Confirm current endpoint parameters and account permissions with your provider before production use.

## Requirements
- Node.js 20+
- MongoDB 7+
- Redis 7+
- DataForSEO or SerpApi credentials

## Setup

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

### 2. Worker (second terminal)
```bash
cd backend
npm run worker
```

### 3. Frontend (third terminal)
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

Open http://localhost:3000.

## Environment
Set `SERP_PROVIDER=dataforseo` or `SERP_PROVIDER=serpapi`.
For flexible switching, change this environment variable and restart the worker.
Never expose provider credentials in frontend code.

## First-use flow
1. Register a user.
2. Create a project with the domain to track.
3. Add competitors (optional).
4. Add keywords manually or upload a CSV with a `keyword` column.
5. Start a rank check. Choose country, city, device and depth (10–100).
6. Review results and export CSV.

## CSV format
```csv
keyword,location,device
electrical panel manufacturer in Delhi,Delhi,desktop
LT panel manufacturer in Noida,Noida,mobile
```

## API overview
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET/POST /api/projects`
- `POST /api/projects/:projectId/competitors`
- `GET/POST /api/projects/:projectId/keywords`
- `POST /api/projects/:projectId/keywords/import`
- `POST /api/projects/:projectId/check`
- `GET /api/projects/:projectId/jobs/:jobId`
- `GET /api/projects/:projectId/results`
- `GET /api/projects/:projectId/history`
- `GET /api/projects/:projectId/export`
- `POST /api/projects/:projectId/schedules`
- `GET /api/projects/:projectId/schedules`

## Production checklist
- Add email verification, password reset, rate limiting and account deletion.
- Use HTTPS and a strong random JWT secret.
- Use managed MongoDB and Redis with backups.
- Add provider credit metering, per-user quotas and billing before opening public signup.
- Add job retry/backoff and dead-letter handling appropriate to your provider.
- Configure CORS to your exact frontend origin.
- Validate provider response formats against live test tasks.
- Add monitoring, audit logs and privacy/retention policies.
- Scheduled jobs require the worker process to stay online.
