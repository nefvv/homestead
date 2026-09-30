# Homestead

A local-first savings goal and mortgage planner. Built with React 19, TypeScript, Vite, Recharts, Lucide, date-fns, financial, and Zod.

## Run locally

Requires Node.js 22.12+ and npm. From this directory:

```sh
npm ci
npm run dev -- --host 0.0.0.0 --port 5175
```

Open http://localhost:5175. HTTPS or localhost is required for Web Crypto. A plain HTTP LAN address cannot unlock a vault.

First-time visitors see clearly labeled sample data. Select **Create your private space** to make an empty, encrypted account. Sample edits are not persisted or copied into new accounts.

## Features

- Current savings, amount remaining, and separate deposit/full-purchase progress.
- Historical balance chart with 6-month, 1-year, and all-time views, plus optional projections.
- Add, edit, search, paginate, and delete dated total balances. One balance per date; future dates are rejected.
- Adjustable goal name, purchase price, cash-deposit percentage, and EUR/USD/GBP currency. Changing currency relabels values; it does not convert them.
- Fixed-rate mortgage calculator: monthly repayment, total interest, total repayment, payoff date, annual schedule, and optional extra monthly repayments.
- Validated JSON import/export and password-encrypted backup/restore.
- Import a Trade Republic transaction CSV as balance history: deposits, withdrawals, card spending, interest, saveback, and trading fees are counted in full, while a buy trade's principal nets out against the cash it cost (see Accounts and privacy).
- Optional "keep me signed in on this device" to skip the password on future visits to the same browser.
- Responsive layouts, keyboard-accessible dialogs, reduced-motion support, and automated contrast checks.

## Financial assumptions

The percentage represents **your required cash deposit**, not the bank's loan share. A EUR 300,000 purchase with a 40% deposit has a EUR 120,000 savings milestone and a EUR 180,000 mortgage.

Balances are snapshots of total savings, not transactions. Average monthly savings is the net balance change divided by elapsed days, multiplied by 365.25/12. It uses observations in the 183 days preceding the latest entry and requires at least three observations spanning 60 days. A flat/declining balance has no completion forecast. Estimates start from the latest recorded balance date; forecasts pause when that balance is more than 60 days old. Dates beyond 100 years are not projected.

Mortgage calculations use the planned deposit, a fixed annual nominal rate divided by 12, and monthly amortization. The assumed start is the projected deposit date, or today if no future date is available; this can be overridden to today. Zero-interest loans and 100% deposits are supported. Fees, tax, inflation, insurance, investment returns, rate changes, loan eligibility, and prepayment penalties are excluded. Displayed currency amounts are rounded; calculations retain precision. These are estimates, not financial advice or a loan offer.

A Trade Republic export is a transaction log, not a balance history, and carries no daily market valuations. The importer turns it into one balance per day: deposits, withdrawals, card spending, interest, saveback, and sale proceeds change the tracked total in full, while a buy trade's principal is treated as a cost-neutral swap of cash for an asset (only its fee/tax changes the total), so a routine purchase doesn't look like a drop in savings. This does not reflect unrealized market gains or losses. An optional starting balance covers transactions before the file's first row; the import is rejected if the computed balance would go negative. Same-day transactions collapse to that day's final balance, and importing again merges into existing history, overwriting any entries on the same dates.

## Accounts and privacy

**This is an encrypted browser vault, not a cloud account service.** A username identifies a vault only in the current browser and origin. There is no automatic device sync, backend database, email verification, or password recovery.

- Financial data is stored only as AES-256-GCM ciphertext in localStorage.
- Each vault has a random 128-bit salt. PBKDF2-SHA-256 with 600,000 iterations derives a non-exportable encryption key from the password. Every save uses a fresh random 96-bit IV.
- Passwords and decrypted plans are not persisted. The last username is stored unencrypted for convenience.
- Reloading locks the account, unless "keep me signed in on this device" was turned on at sign-in. That option stores the derived AES-GCM key itself in IndexedDB as a non-extractable `CryptoKey` - never the password, never exportable key bytes - so a reload or new visit can unlock without retyping the password. It does not weaken the 10-minute idle lock below: idle-locking still requires the password again for the rest of that browser session, even on reload. A remembered device is forgotten (and the password required again) the next time the vault is manually locked. This is still a real security trade-off: malicious script running on the page, or anyone with access to the unlocked browser profile, could use the remembered key while it's active, even though they could never read the password or export the key material from it.
- Manual locking and 10 minutes of inactivity remove the decrypted plan and key references from application state.
- Decryption and edits happen locally. There are no analytics or runtime third-party asset requests. The hosting provider still receives normal web requests and may retain access logs.
- Use a strong, unique password of at least 12 characters. There is no reset mechanism. Keep encrypted backups: clearing browser storage, changing deployment domains, or losing a device otherwise loses the data.
- A readable JSON export contains sensitive plaintext and requires explicit acknowledgement. Imports replace the entire goal/history only after confirmation. Encrypted backups can be restored with the original password under a new local username, preserving any existing vault.
- The local vault does not protect against malicious browser extensions, device malware, compromised application code, or someone using an unlocked session. Separate open tabs are not synchronized; avoid editing one vault in multiple tabs concurrently.

For shared accounts, cloud synchronization, recovery, or centrally enforced authentication, add a managed identity provider and a database with per-user authorization. That infrastructure is not part of this application.

## Deploy to Vercel

1. Import the repository into Vercel and set the **Root Directory** to `prr` (or the location of this directory in your repository).
2. Use the **Vite** framework preset, Node.js 22 or newer, build command `npm run build`, and output directory `dist`.
3. Deploy with HTTPS. Cross-device sync (`/api/vault`) additionally needs `SYNC_TOKEN` and a connected Vercel Blob store (which provides `BLOB_READ_WRITE_TOKEN`); without them the app still works, only sync is unavailable.
4. Create your vault on the deployed domain or restore an encrypted backup there. Localhost storage is not automatically transferred.

`vercel.json` adds a restrictive same-origin Content Security Policy, frame protection, no-referrer policy, and other browser security headers. Inline styles remain enabled for charts and dynamic progress widths. No deployment has been performed automatically.

## Self-hosting with Docker

The `Dockerfile` builds the app and a small Node server (`server/index.ts`, bundled with esbuild) into an image that runs as the unprivileged `node` user on port 3000. The server serves `dist/` with the same security headers as `vercel.json` and runs `api/vault.ts` unchanged.

Storage is chosen at runtime by `api/_storage.ts`: with `BLOB_READ_WRITE_TOKEN` set it uses Vercel Blob, otherwise it stores vaults as JSON files under `STORAGE_DIR` (default `/data`), written atomically via a temp file and rename. Mount a volume at `/data` to keep them.

```sh
docker build --tag prr:local .
docker run --detach --name prr --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  --tmpfs /tmp --env SYNC_TOKEN=change-me --volume prr-data:/data \
  --publish 127.0.0.1:3000:3000 prr:local
```

| Variable                | Default                | Purpose                                |
| ----------------------- | ---------------------- | -------------------------------------- |
| `SYNC_TOKEN`            | (unset: sync disabled) | Bearer token required by `/api/vault`  |
| `BLOB_READ_WRITE_TOKEN` | (unset: local files)   | Use Vercel Blob instead of local files |
| `STORAGE_DIR`           | `/data`                | Directory for local vault files        |
| `STATIC_DIR`            | `/app/dist`            | Built app to serve                     |
| `PORT`                  | `3000`                 | Listen port                            |

`GET /healthz` returns `ok` for container health checks. Browser vaults are tied to the origin, so moving to a new domain requires an encrypted backup and restore (see Accounts and privacy).

## Checks

```sh
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

Unit tests cover savings projections, edge cases, amortization, input validation, encryption, incorrect-password rejection, and Trade Republic CSV parsing. Playwright runs desktop and mobile workflows for account creation, reload locking, edit/delete, goal changes, mortgage calculations, JSON and Trade Republic CSV import/export, backup restoration, automatic locking, remembered-device unlock, asset loading, overflow, and the dashboard's WCAG A/AA accessibility audit. Screenshots are saved in the ignored `test-results` directory.

## Source and assets

- `src/lib/finance.ts`: data schema and financial calculations.
- `src/lib/vault.ts`: Web Crypto, encrypted local persistence, and the remembered-device key store.
- `src/lib/tradeRepublic.ts`: Trade Republic CSV parsing and balance reconstruction.
- `src/components/Views.tsx`: dashboard, chart, history, and mortgage views.
- `src/components/Dialogs.tsx`: account, editing, and backup workflows.
- `src/App.tsx`: application state and session lifecycle.

The home-goal photograph is downloaded from [Unsplash's image CDN](https://images.unsplash.com/photo-1600585154340-be6161a56a0c). It is an illustrative image, not a listed property. DM Sans and Manrope are self-hosted through Fontsource.
