# Apna Mart
*By Triveni Enterprises. Ghar Ka Har Saman, Ab Ghar Tak.*

Grocery ordering for one local store: customer app, delivery app, admin panel and a shared backend.

**Status:** the backend, images and admin panel are complete and ready for review. Both mobile apps have not been started. See `docs/TASKS.md`.

## Run the backend and admin panel
Needs Node.js 22.12 or newer. No Docker or MongoDB install is needed.

```bash
npm install
cp apps/backend/.env.example apps/backend/.env   # skip if .env exists; then fill in the blanks
npm run dev:db         # terminal 1: starts MongoDB and keeps data in apps/backend/.dev-db
npm run setup          # terminal 2, first time only: indexes + admin login, no sample data
npm run dev:backend    # terminal 2
npm run dev:admin      # terminal 3
```

- Admin panel: http://localhost:3000
- API: http://localhost:8000/api/v1
- Interactive API docs: http://localhost:8000/docs
- Health: http://localhost:8000/health

The admin's email and temporary password are `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` in `apps/backend/.env`. You choose a new password at first login.

## Commands
| Command | What it does |
|---|---|
| `npm test` | Integration tests against a real, temporary MongoDB |
| `npm run test:e2e` | Builds the admin panel and drives it in Google Chrome against a temporary database |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm run build -w @apna-mart/backend` | Production build of the API, worker and setup script |
| `npm run assets` | Redraws every image in `assets/` |

## Layout
| Path | Contents |
|---|---|
| `apps/backend` | Node.js + Express API and notification worker |
| `apps/admin-web` | Next.js admin panel |
| `packages/shared-types`, `shared-utils`, `validation`, `api-client` | Types, order rules, money, forms and API client shared by every app |
| `assets/` | Logos, app icons, splash, banners, category and product images. Open `assets/preview.html` |
| `docs/` | Requirements, architecture, database, API, order lifecycle, tasks |
