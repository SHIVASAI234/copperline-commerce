# copperline-commerce

COPPERLINE — Made for Life. Premium drinkware commerce platform with interactive 3D product previews, personalised engraving, curated gift sets, corporate gifting and product care.

> **Demo / Pre-Launch Status**: All product pricing, stock counts, gift cards, customer orders, GTM analytics figures, concept photography, and procedural 3D bottle models in this repository are **clearly labelled demonstration data**. Live payment processing is disabled and no certifications, customer reviews, partnerships, or manufacturing lab reports are claimed.

---

## Target Repository

- **Repository**: `https://github.com/SHIVASAI234/copperline-commerce`
- **Owner**: `SHIVASAI234`
- **Visibility**: Public
- **Default branch**: `main`

---

## Features Implemented

### Brand & Visual System
- **COPPERLINE — *Made for Life.*** vintage-modern identity
- Palette: Forest green (`#25483D`), Heritage copper (`#B87333`), Polished copper (`#D9A47E`), Antique ivory (`#F5F1E8`), Dark walnut (`#49352A`), Graphite (`#202522`), Brushed silver (`#BBC3C0`)
- Typography: Cormorant Garamond (editorial serif), Manrope / DM Sans (controls & body), DM Mono (technical specs)
- **Brand Identity Studio** (`BrandIdentityStudioView`, `LogoComparisonStudio`) presenting **3 selectable refined logo variations** (Continuous CL Monogram, Geometric Vessel Mark, Heritage Maker's Seal) on forest/copper bottles, ivory/forest packaging, monochrome engraving, mobile favicons (`16`/`24`/`32 px`), and navbar — existing active logo and favicon are preserved pending final selection

### Storefront & Product Experience
- Responsive storefront with accessible mobile navigation drawer (`Escape` close, `aria-expanded`, active state, `44 px` touch targets)
- Signature **Copperline One Steel** bottle, full product catalogue (`cl-one-steel`, `cl-copper`, `cl-thermal`, `cl-brew`, `cl-table-set`, `cl-gift-set`), finishes, and accessories (`cl-matching-cup`, `cl-carry-sleeve`)
- **Interactive 3D Product & Gift Unboxing Studio** (Three.js) with rotation, zoom, lid opening, material inspection, component hotspots, and forest-green box unboxing
- **Accessible Static View Fallback** keeping the WebGL canvas mounted for instant toggle while providing finish photography, live engraving preview, specs, and pricing
- **Personalisation Studio** with live name/initials engraving, serif/sans/mono font options, placement selector, light-finish contrast adaptation, inline MIME/size upload validation (PNG/JPG/SVG, max 2 MB), gift card note, and spelling confirmation
- **Gift Hamper Configurator**, **Corporate Quotation Portal**, **Campus Partnerships**, **Authenticity / Care**, and **Replacement Parts** (`part-lid`, `part-seal`, `part-handle`, `part-brush`)
- **Shopping Bag & Sandbox Checkout** with live itemised pricing, tax/shipping calculation, promo/gift-card ledger support, and server-side catalog price validation

### Accounts, RBAC & Protected Operations
- Customer account view (Google Sign-In via Firebase Auth, orders, saved items, warranties, support, replacement parts)
- **12-role least-privilege RBAC** (`visitor`, `customer`, `corporate_buyer`, `corporate_manager`, `university_buyer`, `fulfilment_staff`, `engraving_staff`, `support`, `finance`, `marketing`, `administrator`, `security_administrator`)
- Protected **Admin & Internal GTM Dashboard** (campaigns, segments, lead pipeline, channel attribution, org-isolated corporate quotes, MFA-gated quote approvals, role matrix, hash-chained audit trail, webhook self-test, backup runbook)
- Note: Legacy hardcoded admin PIN login is disabled; privileged routes enforce server-side authentication and authorization

---

## Architecture

```text
.
├── server.ts                      # Express API + Vite dev middleware / static dist server (port 3000)
├── server/
│   ├── authzEngine.ts             # Row-level authorization mirroring firestore.rules
│   ├── commerceData.ts            # Authoritative catalog/part prices & clearly labelled sample GTM data
│   └── security.ts                # Rate limiting, Firebase token check, pricing engine, artwork validation, HMAC webhooks, audit chain
├── src/
│   ├── App.tsx                    # SPA routing shell & ErrorBoundary
│   ├── assets/images/             # Original Copperline studio & lifestyle imagery
│   ├── components/                # Storefront, 3D studio, personalisation, brand studio, bag, account, admin, GTM views
│   ├── context/                   # AuthContext & StoreContext
│   ├── data/catalog.ts            # Client catalog, currencies, sample pricing & finish metadata
│   ├── lib/firebase.ts            # Firebase Web SDK initialization (explicit database ID)
│   ├── security/rbac.ts           # Shared 12-role definitions & capability matrix
│   ├── styles/main.css            # Tailwind v4 global styling & finish filters
│   ├── three/                     # Procedural Three.js bottle/gift-box models, textures, studio engine & sound
│   └── webgl/                     # Hero & specs ambient canvas helpers
├── public/                        # Static fonts (DM Sans / DM Mono) & active favicon assets
├── tests/securityAndCommerce.test.ts  # 33 automated security, RBAC, pricing, SKU & webhook tests
├── docs/
│   ├── BACKUP_AND_RECOVERY.md     # Production backup, PITR, restore drill & incident runbook
│   ├── BRAND_AND_LAUNCH_CHECKLIST.md  # Pre-launch supplier, testing, trademark & packaging checklist
│   └── BRAND_GUIDELINES.md        # Brand palette, typography, logo files, finishes & packaging spec
├── ASSET_MANIFEST.md              # Audit of local assets, external font URLs & pending CAD/print files
├── firebase.json                  # Firebase CLI configuration (named Firestore database)
├── firestore.indexes.json         # Firestore composite indexes & field overrides
├── firestore.rules                # Hardened default-deny Firestore Security Rules
├── firebase-blueprint.json        # Entity & collection schema blueprint
├── firebase-applet-config.json    # Public Firebase Web SDK client configuration (no private secrets)
├── security_spec.md               # Security invariants & threat model notes
├── Dockerfile                     # Multi-stage non-root production image for Google Cloud Run
├── .dockerignore                  # Excludes secrets, uploads, node_modules & dist from Docker context
├── eslint.config.js               # Flat ESLint config with @firebase/eslint-plugin-security-rules
├── .env.example                   # Safe empty-placeholder environment variable template
├── .gitignore                     # Excludes .env, credentials, private uploads, build & cache files
├── LICENSE                        # MIT License — Copyright (c) 2026 SHIVASAI CHAVALA
├── bun.lock                       # Dependency lockfile
└── package.json                   # Scripts and dependencies
```

---

## Prerequisites

- **Node.js 20+** (recommended LTS) or **Bun**
- **npm** (or **bun**) for installing packages
- Optional for production / rules work: **Firebase CLI** (`firebase-tools`) and **Google Cloud SDK** (`gcloud`)

---

## Local Installation

```bash
git clone https://github.com/SHIVASAI234/copperline-commerce.git
cd copperline-commerce
npm install
# or: bun install
```

*(Optional)* Copy the safe template if you want to override local defaults:

```bash
cp .env.example .env
```

Local demo mode requires **no manual secrets** to start.

---

## Environment Variables

| Variable | Scope | Required in Demo | Description |
|---|---|---|---|
| `NODE_ENV` | Server | No (defaults to dev) | Set to `production` when serving the built `dist/` bundle. Disables sandbox session issuer and enforces mandatory `PAYMENT_WEBHOOK_SECRET` verification (fails closed if missing). |
| `PORT` | Server | No (defaults to `3000`) | HTTP listen port (`0.0.0.0`). Automatically injected by Google Cloud Run. |
| `DEMO_MODE` | Server | No (`true` in dev) | Explicit demo flag. When `true` in non-production, payment integration is optional, real payments remain disabled, checkout runs as a simulation, and webhook self-tests use a temporary in-memory secret. Set `DEMO_MODE=false` to require `PAYMENT_WEBHOOK_SECRET` even outside production. |
| `PAYMENT_WEBHOOK_SECRET` | Server only | No in non-prod demo | **Mandatory in production.** Live payment provider HMAC-SHA256 webhook signing secret (left empty in `.env.example`; supply via Secret Manager). Webhook requests are rejected with `503` if unset or `401` if invalid. |
| `SESSION_SIGNING_SECRET` | Server only | No in non-prod demo | Optional production server-side secret for signing session tokens (left empty in `.env.example`). |

**Security rules for env vars:**
- Never commit `.env` or any file containing real credentials or private keys.
- Never prefix secrets with `VITE_`; Vite exposes `VITE_*` variables in browser bundles.

---

## Development & Production Build Commands

```bash
# Development server (Express API + Vite HMR middleware on http://localhost:3000)
npm run dev

# Type-check (TypeScript)
npm run lint

# Build frontend bundle to dist/
npm run build

# Start production server serving dist/ + /api/*
NODE_ENV=production npm start
```

---

## Firebase Setup

This repository includes:
- `firebase-applet-config.json` — **public** Firebase Web SDK client identifiers (`apiKey`, `projectId`, `authDomain`, `firestoreDatabaseId`, etc.). Firebase web API keys identify the project to browsers; they are **not** private server secrets. Restrict them by HTTP referrer in Google Cloud Console for production.
- `firestore.rules` — default-deny rules enforcing verified email, 12-role RBAC, customer ownership, organisation membership isolation, immutable pricing/owner fields, terminal locking on orders/gift cards/quotes, and append-only audit logs.
- `firebase-blueprint.json` — documented Firestore entity schemas and paths.

To point the app at your own production Firebase project:
1. Create a Firebase project and Firestore database (Enterprise/named database supported via `firestoreDatabaseId`).
2. Enable **Authentication → Google** (and configure **Authorized Domains** plus **MFA** for privileged staff accounts).
3. Replace the public client fields in `firebase-applet-config.json` with your project's Web App config.
4. Lint and deploy Firestore rules:
   ```bash
   npx eslint firestore.rules
   firebase deploy --only firestore:rules
   ```
5. Update the bootstrap administrator email inside `firestore.rules`, `server/security.ts`, and `src/context/AuthContext.tsx` before deploying to your own organisation's project.
6. Keep any Firebase service-account JSON strictly outside the repository (use IAM Workload Identity / Cloud Run default service account in production).

---

## Testing & Verification Commands

```bash
# TypeScript type-check
npm run lint

# Firestore security rules lint
npx eslint firestore.rules

# Automated security, RBAC, catalog SKU, replacement-part & webhook test suite
npm run test:security

# Production Vite build
npm run build
```

When running the local server (`npm run dev`), health status is available at:
`GET http://127.0.0.1:3000/api/health`

---

## Google Cloud Run Deployment (Production Outline)

1. Build and verify locally (`npm run lint`, `npm run test:security`, `npm run build`).
2. Create a secret in **Google Secret Manager** for your live payment provider's webhook signing key (`PAYMENT_WEBHOOK_SECRET`).
3. Deploy from source or container image exposing `PORT` (default `8080` on Cloud Run, automatically read by `server.ts` via `process.env.PORT || 3000`):
   ```bash
   gcloud run deploy copperline-commerce \
     --source . \
     --region europe-west2 \
     --allow-unauthenticated \
     --set-env-vars NODE_ENV=production \
     --set-secrets PAYMENT_WEBHOOK_SECRET=PAYMENT_WEBHOOK_SECRET:latest
   ```
   *(The included `Dockerfile` uses a multi-stage non-root Node 20 build and runs `npm start` on `PORT=8080` with zero embedded secrets.)*
4. Add the Cloud Run URL to **Firebase Authentication → Settings → Authorized domains**.
5. Replace local demo storage (`.private_uploads/` and in-memory maps) with Firestore, private Google Cloud Storage (with malware scanning + signed URLs), distributed rate limiting (Redis / Cloud Armor), and a live PCI-compliant payment processor before accepting real orders.

See `docs/BACKUP_AND_RECOVERY.md` for PITR, backup exports, restore drills, and incident response procedures.

---

## Known Limitations & Demo-Only Features

- **Sandbox commerce only**: Checkout, gift cards (`CL-GIFT-50-SANDBOX`, `CL-GIFT-25-SANDBOX`), orders, corporate quotes, and GTM metrics are demonstration data; real payments are intentionally disabled.
- **In-memory API demo store**: Express demo orders, quotes, GTM leads/campaigns, gift-card ledger, and hash-chained audit logs live in memory for local preview and reset on server restart.
- **Local artwork directory**: Uploaded artwork in demo mode validates MIME/magic bytes/XSS/path traversal/size and writes to `.private_uploads/` (gitignored). Move to private GCS before production.
- **Indicative EUR VAT discrepancy**: Client display in `src/data/catalog.ts` labels EUR VAT as `23%` while the server demo calculation in `server/commerceData.ts` applies `21%`. Align both to your target tax jurisdiction prior to production checkout.
- **Starter-tier Firebase Admin note**: Server-side `verifyIdToken()` works without elevated IAM, whereas Admin SDK Firestore/Auth management requires a billing-enabled Firebase project you own.
- **Brand & manufacturing items pending**: Final logo selection among the 3 options in Brand Identity Studio, trademark clearance, verified CAD `.glb`/`.gltf` assets, supplier samples, laser-engraving physical tolerances, and independent food-contact/material lab certifications remain open (tracked in `docs/BRAND_AND_LAUNCH_CHECKLIST.md`).
- **Bootstrap admin email in code**: `shivasaichavala777@gmail.com` is referenced as the verified bootstrap admin (`email_verified == true` enforced) in `firestore.rules`, `server/security.ts`, and `src/context/AuthContext.tsx` and mirrored in `security_spec.md` and the unit test. It is visible because this repository is Public—replace it if handing the repository to another operator.
- **Public Firebase Web API key**: `firebase-applet-config.json` contains public browser-side Firebase identifiers protected by `firestore.rules`; restrict it by **HTTP referrer** in Google Cloud Console and keep Firebase Authorized Domains limited to your own domains.

---

## GitHub Synchronization

If working in an environment without a local `.git` remote attached, use the **GitHub Sync** panel in the workspace interface to connect and sync directly to `SHIVASAI234/copperline-commerce` on branch `main`.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details. Copyright (c) 2026 SHIVASAI CHAVALA.
