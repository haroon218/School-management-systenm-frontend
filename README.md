# School Management SaaS — Frontend

Angular 22 web app for the multi-tenant school management platform: admin dashboards, admissions, academics, attendance, exams, fees, payroll and more.
It uses a custom design system built on Tailwind CSS v4 and the Angular CDK, with light/dark themes and per-school branding.

## Quick start
```bash
npm install
npm start          # http://localhost:4200 → "Explore demo workspace"
npm test
npm run build
```
The API is [School-management-system-backend](https://github.com/haroon218/School-management-system-backend) (Go). Development builds expect it at `http://localhost:8080`.

## Documentation
| Doc | What |
|---|---|
| [docs/product/PRODUCT_PLAN.md](docs/product/PRODUCT_PLAN.md) | Vision, personas, module map, phases |
| [docs/product/MODULES.md](docs/product/MODULES.md) | Feature and business rules for all modules |
| [docs/UI_MODULES.md](docs/UI_MODULES.md) | Screens and routes per module and portal |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Tokens, components, UX patterns |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Structure, state, routing, HTTP, performance |
| [docs/STANDARDS.md](docs/STANDARDS.md) | Coding standards |
| [docs/API_CONVENTIONS.md](docs/API_CONVENTIONS.md) | API envelopes, errors, pagination |
| [docs/PROGRESS.md](docs/PROGRESS.md) | Done and next |

## Deploy (Vercel, free)

`vercel.json` builds the web app and forwards `/api/*` to the API, so the browser only ever talks to one
site (sign-in cookies stay first-party).

1. vercel.com → **Add New → Project** → import this repository; keep the settings from `vercel.json`.
2. If your API is not at `https://school-management-system-backend-vf1l.onrender.com`, change the `/api/:path*` destination in `vercel.json`.
3. Deploy, then set the API's `APP_BASE_URL` and `CORS_ALLOWED_ORIGINS` to this site's URL.

Full walkthrough (database, API, seed data): `docs/DEPLOY.md` in the backend repository.
