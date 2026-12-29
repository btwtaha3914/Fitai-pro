# FitAI Pro

[Phase 16](docs/memberships.md) local development. Use Node 24 and npm from frontend/.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev -- -H 127.0.0.1 -p 3100
```

Visit http://127.0.0.1:3100. For registration and login, follow the [local API setup](backend/README.md) first. See frontend/.env.example for the optional public origin. Never put provider keys in NEXT_PUBLIC variables.

For production checks run npm.cmd run build then npm.cmd start -- -H 127.0.0.1 -p 3100. Set $env:TEST_URL = "http://127.0.0.1:3100" in the test terminal. In another terminal run npm.cmd test from frontend with Microsoft Edge installed. The browser suite writes review images to docs/. Set TEST_URL to test another local port.

## Architecture

- frontend/src/app handles the root layout, static route generation, metadata and shared responsive styles.
- components holds public navigation, forms and homepage sections. features contains the interactive exercise catalog, muscle selector, community feed, dashboard and lazy chart. lib/data.ts is the sample content and route registry.
- frontend/public holds optimized WebP files. See docs/assets.md for provenance.
- [Backend setup](backend/README.md) describes PostgreSQL migrations, API startup and local account tests.

## Scope checklist
- [x] Next.js foundation, local fonts and reusable dark theme
- [x] Eight public screens including account form previews
- [x] Ten member-only dashboard views with server-side session checks
- [x] Responsive layouts and motion preferences
- [x] 1,016 catalog entries, 143 local demonstrations and 873 YouTube assignments, muscle and equipment filtering, two illustrated body maps with 22 selectable groups
- [x] Single-session builder, editable order, sets and reps, and live set tracking
- [x] Weekly calendar, members-only community and metric plate calculator
- [x] User authorized Phase 2
- [x] FastAPI, PostgreSQL, Alembic, registration, login, logout, profile and protected admin stats
- [x] Profile editing, weekly training goals, account workout sync and completed session history
- [x] Training preferences, one-time recovery codes, password changes, nutrition diary, weekly activity and goal progress
- [x] Administration, user access, editorial publishing, reporting, settings and audit log
- [x] Database-backed exercise library, filtering, training details and administrator create, edit, archive and restore
- [x] Interactive 3D anatomy, named region picking, muscle details, exercise mapping, instructor steps, local speed controls, three narrated 3D exercise illustrations
- [ ] Professional review of example training guidance and anatomy and exact instructor clips for outstanding variations
- [x] Workout analytics, private measurements, achievements and meal calendar
- [x] Local coach, browser voice, community publishing and moderation
- [x] Public pricing, membership limits, business workspaces, local billing simulation and member alerts
- [ ] Stripe end-to-end sandbox validation with provider credentials
- [ ] Production security, accessibility and deployment review

Use fictional inputs only. Registration stores local accounts and hashed passwords. Public visitors can browse videos, both 2D muscle maps and resources. All dashboard routes require a valid login, including the 3D explorer, workout tools, AI companion and community. The server validates the root-scoped HttpOnly session with the API. Older API-only cookies require a fresh login. Signed-in users have an active workout, saved plans and a calendar in PostgreSQL. The final set records a snapshot of the plan and elapsed time. The overview shows the latest 30 sessions. Progress lists the complete workout history. Animations follow the device reduced-motion preference. Staff sessions open the standalone admin workspace. Community posts, likes and comments persist in PostgreSQL. Active timers are local to the page. Signed-in meals and hydration are saved by date using Save diary. Fitness imagery is illustrative.

[Phase 20 tracking tests and limitations](docs/phase-20.md)

[Phase 21 camera tracking results and limitations](docs/phase-21.md)

[Phase 22 frame loss and camera recovery tests](docs/phase-22.md)

[Phase 23 tracking and camera review](docs/phase-23.md)

[Phase 24 personal range calibration and remaining errors](docs/phase-24.md)
