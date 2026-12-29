# Apna Mart
*By Triveni Enterprises. Ghar Ka Har Saman, Ab Ghar Tak.*

Grocery ordering for one local store: customer app, delivery app, admin panel and a shared backend.

**Status:** the backend, admin panel, website, customer app and delivery app are built and tested in Chrome. Still to do: real phones, push, AWS and the store release. See `docs/TASKS.md`.

## Public website

`npm run dev:website` shows a preview at http://localhost:4000. Products, prices, banners, store hours and delivery charges come live from the backend; without it the site falls back to fixed content. Fill the business details in `apps/website/site.config.json`, then `npm run build:website` writes the finished site to `apps/website/dist`, ready for any static host. Set `apiUrl` there to the live backend, and `WEBSITE_URL` in the backend to the website address. `npm run test:e2e -w @apna-mart/website` tests it in Chrome. It refuses to build while required details are missing.

Links for Play Console: privacy policy `/privacy/`, account deletion `/delete-account/`.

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
| `apps/website` | Public website with contact and policy pages |
| `apps/admin-web` | Next.js admin panel |
| `packages/shared-types`, `shared-utils`, `validation`, `api-client` | Types, order rules, money, forms and API client shared by every app |
| `assets/` | Logos, app icons, splash, banners, category and product images. Open `assets/preview.html` |
| `docs/` | Requirements, architecture, database, API, order lifecycle, tasks |

## Delivery app

1. Start the database, backend and admin panel, then create the delivery person under **Delivery** in the admin panel.
2. `npm run dev:delivery`, then press `w` for a browser, or scan the code with a phone on the same Wi-Fi. The app finds the backend on this computer by itself.
3. Log in with the number and password you gave the delivery person.

Expo Go on Android cannot receive push notifications. For those, set `EXPO_PUBLIC_EAS_PROJECT_ID` (from `eas init`) and make a build: `cd apps/delivery-app && eas build --profile preview --platform android`. Real builds also need `EXPO_PUBLIC_API_URL` set to the live https address, in the EAS environment.

`npm run test:e2e:delivery` drives the whole delivery flow in Chrome against a temporary database.

## Customer app

1. Start the database and backend. Add categories and products in the admin panel: the app shows only what is there.
2. `npm run dev:customer`, then press `w` for a browser, or scan the code with a phone on the same Wi-Fi.
3. Look around without an account; the app asks for one at checkout.

To run it beside the delivery app, give it another port: `cd apps/customer-app && npx expo start --port 8082`.

The home shelves come from the product settings: **Featured**, **Popular**, and **Daily essentials**, which holds the products that are neither, in display order.

Phone builds and push work as for the delivery app, with their own Expo project: `cd apps/customer-app && eas init`, then `eas build --profile preview --platform android` for an APK, or `--profile production` for the Play Store file.

`npm run test:e2e:customer` drives the whole shop in Chrome against a temporary database: guest cart, account, address, price change, lost reply, order tracking, cancelling, reordering, coupons, in-app alerts, offline and logout.
