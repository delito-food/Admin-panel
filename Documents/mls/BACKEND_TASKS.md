# MLS Handicrafts — Backend Build Plan & Task List

**Stack:** Firebase (Auth + Cloud Firestore + Cloud Functions 2nd gen + App Hosting for both frontends) · Razorpay (payments) · Cloudinary (images)
**Written from:** `mls-storefront` and `mls-admin` as they are today (Next.js 16.4.6, all data in `localStorage` key `mls-store-v4`, seeded from `mls-storefront/lib/mls/data.json`).

> Note: the storefront README's migration table mentions **Cloudflare R2** and **MSG91**. This plan uses **Cloudinary** for images, as now decided. MSG91 is listed only as an option for OTP/SMS (see Decisions).

## Progress

| Milestone | Status |
|---|---|
| M1 Foundations — `mls-backend` repo: Firebase config, rules, indexes, API skeleton, middleware, CI-ready tests | ✅ code done — your console steps in `MANUAL_STEPS.md` |
| M2 Catalogue — public endpoints, pricing port, cart quote, seed script | ✅ backend done · ⏳ frontends not yet switched to the API, Cloudinary migration pending |
| M3 Admin catalogue · M4 Accounts · M5 Checkout & Razorpay · M6 Orders · M7 Donations/reviews/FX · M8 Launch | ⏳ |

---

## 0. Architecture

```
 ┌──────────────────────────┐        ┌──────────────────────────┐
 │ mls-storefront           │        │ mls-admin                │
 │ App Hosting (Singapore)  │        │ App Hosting (Singapore)  │
 │ Firebase Auth client SDK │        │ Firebase Auth (admin     │
 │ Razorpay checkout.js     │        │ claim) + Cloudinary      │
 └────────────┬─────────────┘        │ signed direct upload     │
              │ HTTPS + Firebase ID  └────────────┬─────────────┘
              │ token (Bearer)                    │
              ▼                                   ▼
 ┌─────────────────────────────────────────────────────────────┐
 │ mls-backend  (private GitHub repo #3, deployed by Firebase)  │
 │  Cloud Functions 2nd gen · region asia-south1 (Mumbai)       │
 │   • api            → Express REST API  (/v1/...)             │
 │   • razorpayWebhook→ POST /v1/webhooks/razorpay (raw body)   │
 │   • triggers       → Firestore / Auth event functions        │
 │   • scheduled      → FX rates, stock release, coupons, recon │
 │  Cloud Firestore (asia-south1) · Secret Manager · App Check  │
 └───────────────┬───────────────────────────┬─────────────────┘
                 │                           │
          Razorpay API + webhooks      Cloudinary Upload/Admin API
```

Rules that hold everywhere:
- **The server decides every price.** Port `M.calc()` from `lib/mls/core.js` to `functions/src/lib/pricing.ts`; the browser total is only a preview.
- **Secrets never reach the frontends.** Razorpay key secret, webhook secret and Cloudinary API secret live only in Firebase Secret Manager.
- **Orders, payments, stock, coupons-used and customer totals are written only by Functions** (Admin SDK). Clients can't write them.
- Money is stored in **INR integer rupees** (as today) plus the charged currency snapshot (`cur`, `rate`, `disp`) per order.

---

## 1. Decisions to confirm before coding

| # | Decision | Recommendation |
|---|---|---|
| D1 | Where the backend code lives | A **third private repo `mls-backend`** (functions, rules, indexes, seed scripts). Keeps secrets/rules out of the frontends. |
| D2 | Admin URL | **`admin.<yourdomain>`** as its own App Hosting backend. The `/admin` rewrite only existed to share `localStorage`; with Firestore it's no longer needed. (Keeping the rewrite still works.) |
| D3 | Phone OTP login | **Firebase Phone Auth** (no extra vendor). Alternative: MSG91 OTP → Firebase custom token (cheaper SMS at volume, needs 2 extra endpoints, listed in §8.3). |
| D4 | Email / SMS / WhatsApp notifications | Email via **Resend or Brevo** (or Firebase "Trigger Email" extension); SMS/WhatsApp via **MSG91** later. |
| D5 | Guest checkout | **Yes**, using Firebase **anonymous auth** (upgrades to a real account on sign-up). |
| D6 | Courier | Manual courier + AWB in admin for v1 (as the UI does now). Shiprocket API later. |
| D7 | Exchange rates | Daily scheduled job from an FX API (e.g. Open Exchange Rates / exchangerate.host), admin can override. |
| D8 | PayPal (shown in UI for international) | Enable **PayPal through Razorpay** if Razorpay approves it for your account; otherwise remove the PayPal option from the UI. |
| D9 | Search | Search inside the API over a cached catalogue (fine below ~1,000 products). Algolia/Typesense only if needed later. |
| D10 | Frontend hosting | **Decided: Firebase App Hosting** (region `asia-southeast1`, Mumbai not offered). |

---

## 2. Accounts & one-time setup

- [ ] Create **two Firebase projects**: `mls-handicrafts-dev` and `mls-handicrafts-prod`.
- [ ] Upgrade both to the **Blaze** plan (Functions and outbound calls to Razorpay/Cloudinary need it). Set **budget alerts** (e.g. ₹1,000 / ₹3,000 / month) in Google Cloud Billing.
- [ ] Create **Razorpay** account → complete KYC/activation (business PAN, GSTIN, bank account, website URL with policies pages live).
- [ ] Create **Cloudinary** account (one product environment per Firebase env, or one with `dev/` and `prod/` root folders).
- [ ] Create GitHub private repos: `mls-storefront`, `mls-admin`, `mls-backend`.
- [ ] App Hosting: connect `mls-storefront` and `mls-admin` from GitHub (§12).
- [ ] Domain: point `www.<domain>` → storefront, `admin.<domain>` → admin, `api.<domain>` → Firebase Hosting (API proxy, §3.9).
- [ ] Publish legal pages (Privacy, Terms, Shipping, Returns/Refund, Contact) — **Razorpay activation requires them**.

---

## 3. Firebase configuration

### 3.1 Firestore
- [ ] Create database in **Native mode**, location **`asia-south1` (Mumbai)** — cannot be changed later.
- [ ] Deploy `firestore.rules` (§6) and `firestore.indexes.json` (§7) from `mls-backend`.
- [ ] Enable **Point-in-time recovery** and a **daily scheduled backup** (retain 7–14 days) on prod.
- [ ] TTL policies: `webhookEvents.expireAt` (90 days), `otpSessions.expireAt` (if MSG91), `carts.expireAt` for guest carts (30 days).

### 3.2 Authentication
- [ ] Providers: **Email/Password** (with email verification), **Phone** (D3), **Anonymous** (guest checkout, D5). Google sign-in optional.
- [ ] Phone: set **SMS region policy** (allow India + the 10 export countries you ship to), add **test phone numbers** for dev, keep reCAPTCHA verification on.
- [ ] Customise email templates (password reset, verify email) with "MLS Handicrafts", sender name, and a custom action URL on your domain.
- [ ] **Authorized domains**: `localhost`, the two `*.hosted.app` App Hosting URLs, `www.<domain>`, `admin.<domain>`. (No wildcards — add each backend URL.)
- [ ] Password policy: min 8 chars; enable email-enumeration protection.
- [ ] Admin access = **custom claim `admin: true`** (and `superAdmin: true` for you). Set via `scripts/set-admin.ts` the first time; afterwards via the admin API.
- [ ] (Optional) Upgrade to **Identity Platform** to use **blocking functions** (`beforeUserSignedIn`) — lets you reject blocked customers at sign-in. Without it, blocking = disabling the Auth user + revoking tokens (works fine).

### 3.3 Cloud Functions
- [ ] 2nd gen, **TypeScript**, **Node 22**, region **`asia-south1`** for everything.
- [ ] `api` (HTTPS, Express): memory 512 MiB, timeout 60 s, concurrency 80, `maxInstances` 10, `minInstances` 1 on prod (no cold starts at checkout; ~small monthly cost) / 0 on dev.
- [ ] `razorpayWebhook` (HTTPS, separate function so it's isolated and uses `req.rawBody`).
- [ ] Event + scheduled functions listed in §9.
- [ ] Use `defineSecret()` for secrets and `defineString()` for params (§3.5).
- [ ] Structured logging (`firebase-functions/logger`), and error alerting in Cloud Monitoring for 5xx rate and webhook failures.

### 3.4 App Check
- [ ] Register both web apps with **reCAPTCHA Enterprise** provider.
- [ ] Enforce App Check on **Firestore** (after rollout) and verify the `X-Firebase-AppCheck` header in the `api` function middleware (skip for the Razorpay webhook).
- [ ] Debug tokens for localhost/dev.

### 3.5 Secrets & params (Secret Manager / `.env.<project>`)
| Name | Type | Used for |
|---|---|---|
| `RAZORPAY_KEY_ID` | secret | Razorpay API (test key on dev, live key on prod) |
| `RAZORPAY_KEY_SECRET` | secret | Create orders, verify payment signature, refunds |
| `RAZORPAY_WEBHOOK_SECRET` | secret | Verify webhook signature |
| `CLOUDINARY_CLOUD_NAME` | param | Upload/delivery |
| `CLOUDINARY_API_KEY` | secret | Signed uploads, deletes |
| `CLOUDINARY_API_SECRET` | secret | Signing |
| `FX_API_KEY` | secret | Daily exchange rates (D7) |
| `EMAIL_API_KEY` | secret | Order / donation emails (D4) |
| `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` | secret | Only if D3/D4 use MSG91 |
| `REVALIDATE_SECRET` | secret | Calls storefront `/api/revalidate` after catalogue edits |
| `CORS_ORIGINS` | param | Comma list: storefront + admin domains incl. `*.hosted.app` URLs (+ localhost on dev) |
| `STOREFRONT_URL`, `ADMIN_URL` | param | Links in emails, revalidation |
| `ORDER_PREFIX` | param | `MLS-` |
| `PAYMENT_HOLD_MINUTES` | param | Stock reservation window (30) |

### 3.6 Local development
- [ ] `firebase.json` emulators: Auth 9099, Firestore 8080, Functions 5001, Hosting 5000, UI 4000.
- [ ] `npm run seed:emulator` loads data.json into the emulator (§13).
- [ ] Razorpay **test mode** keys locally; expose the webhook with `ngrok`/Cloudflare Tunnel to test webhooks.

### 3.7 CI/CD for `mls-backend`
- [ ] GitHub Actions: lint + typecheck + unit tests + rules tests (emulator) on PR.
- [ ] On push to `main` → `firebase deploy --only functions,firestore,hosting -P dev`; on tag `v*` → `-P prod`.
- [ ] Auth from Actions via **Workload Identity Federation** (preferred) or a deploy service-account key stored as a GitHub secret. Roles: Cloud Functions Admin, Firebase Rules Admin, Cloud Datastore Index Admin, Service Account User, Secret Manager Secret Accessor, Firebase Hosting Admin.

### 3.8 IAM
- [ ] Functions run as a dedicated service account with only: Firestore User, Secret Manager Secret Accessor, Firebase Auth Admin, Logs Writer.

### 3.9 API domain (optional but nicer)
- [ ] Firebase Hosting site `mls-api` with rewrite `"/v1/**" → function api (asia-south1)` and connect `api.<domain>`. Frontends then call `https://api.<domain>/v1/...`.

---

## 4. `mls-backend` repo layout

```
mls-backend/
  firebase.json  .firebaserc  firestore.rules  firestore.indexes.json
  functions/
    package.json  tsconfig.json  .env.dev  .env.prod
    src/
      index.ts                 exports every function
      api/app.ts               Express app: cors, json, auth, appCheck, errors, rate-limit
      api/middleware/          auth.ts (verifyIdToken), admin.ts (claim), appCheck.ts, validate.ts (zod)
      api/routes/              public.ts cart.ts checkout.ts me.ts reviews.ts donations.ts admin/*.ts
      webhooks/razorpay.ts
      triggers/                orders.ts products.ts reviews.ts users.ts
      scheduled/               fxRates.ts releaseStock.ts coupons.ts reconcile.ts
      lib/                     pricing.ts (port of M.calc) razorpay.ts cloudinary.ts counters.ts
                               stock.ts notify.ts csv.ts revalidate.ts audit.ts
      schemas/                 zod schemas = shared types for request bodies
  scripts/  seed.ts  migrate-images.ts  set-admin.ts
  test/     rules.test.ts  pricing.test.ts  checkout.test.ts
```
Packages: `firebase-admin`, `firebase-functions`, `express`, `cors`, `zod`, `razorpay`, `cloudinary`, `nanoid`; dev: `typescript`, `vitest`, `@firebase/rules-unit-testing`.

---

## 5. Firestore data model

Shapes follow what the UI already uses in `data.json`, so the frontends change as little as possible.

| Collection / doc | Key fields | Written by |
|---|---|---|
| `products/{slug}` | `name, title, sku, asin, amazonUrl, cats[], material, size, spec, kind, desc, blurb, care, bullets[], specs[], feats[]`, `images[{publicId, w, h, alt, lifestyle}]`, `variants[{id, label, price, mrp, stock, sku}]`, `finishes[]`, denormalised `price, mrp, stock` (min/sum of variants), `status: Active\|Draft\|Archived`, `featured, isNew, highlight`, `amazon{rating, reviews}`, `site{rating, count}`, `score, pop`, `searchText`, `createdAt, updatedAt` | admin API |
| `categories/{id}` | `name, slug, parent, desc, short, img(publicId), order, live, home, nav, highlight, weightFilter, count` | admin API (+ trigger for `count`) |
| `coupons/{CODE}` | `type: pct\|flat, val, cap, min, scope('all'\|catId), limit, used, perUserLimit, startsAt, until, status: Active\|Scheduled\|Paused\|Expired` | admin API (+ `used` by Functions) |
| `couponRedemptions/{code_orderNo}` | `code, uid, orderNo, amount, at` | Functions |
| `users/{uid}` | `name, email, phone, country, status: Active\|Blocked, ordersCount, spent(INR), joinedAt, lastOrderAt, marketingOptIn` | user (name/phone/country only) + Functions |
| `users/{uid}/addresses/{id}` | `tag, name, phone, line, line2, city, state, pin, country, dflt` | user |
| `users/{uid}/wishlist/{pid}` | `addedAt` | user |
| `carts/{uid}` | `lines[{pid, v, f, qty}], coupon, updatedAt, expireAt` | user |
| `orders/{orderNo}` | `uid, guest, customer{name,email,phone}, shipTo{…, country}, items[{pid, name, var, finish, qty, price, mrp, img, dprice}]`, INR `sub, coupon, code, delivery, fee, total`, `cur, rate, disp{sub,coupon,delivery,fee,total}`, `pay{method: razorpay\|cod, status: Unpaid\|Paid\|Due on delivery\|Failed\|Refund initiated\|Refunded\|Partially refunded, rzpOrderId, rzpPaymentId, instrument(upi/card/netbanking/wallet/paypal), refunds[]}`, `status`, `courier, awb, trackingUrl`, `history[{s, at, by, note}]`, `invoiceNo`, `idemKey`, `expiresAt`, `createdAt` | **Functions only** |
| `orders/{no}/messages/{id}` | admin → customer messages (`text, channel, sentAt, by`) | Functions |
| `reviews/{id}` | `pid, uid, name, rating, title, body, orderNo, verified, status: pending\|published\|hidden, createdAt` | user create (via API) + admin |
| `testimonials/{id}` | `name, city, country, pid, source, ok(consent), pub, quote, order` | admin |
| `donations/{id}` | `name, email, phone, amount, cur, type: once\|monthly, inMemoryOf, wantsReceipt, rzpOrderId/rzpPaymentId/rzpSubscriptionId, status, createdAt` | Functions |
| `settings/intl` | `currencies{INR,USD,…:{sym, rate, dec, name}}, zones{IN,G,W:{name, fee, free, days}}, countries[{code, name, cur, zone, dial, on}], asOf, rateSource, manualOverride` | admin + FX job |
| `settings/home` | `hero[], cycle{}, deal, top[], gift, authImg` | admin |
| `settings/brand` | `since, city, numbers[], markets[], storyImg, …, contact{phone, email, hours}` | admin |
| `settings/donate` | `raised, goal, families, amounts[], impact[]` | admin (+ `raised` by Functions) |
| `settings/amazonStats` | `products, ratings, rated, avg, storefront` | admin/script |
| `counters/orders`, `counters/invoices` | `next` (transaction-incremented; orders continue from `MLS-10509`) | Functions |
| `stats/daily_{YYYYMMDD}`, `stats/totals` | `revenue, orders, units, aov, byPay{}, byCountry{}` | trigger |
| `newsletter/{emailHash}` | `email, source, at, consent` | API |
| `contactMessages/{id}` | `name, email, phone, subject, body, at, handled` | API |
| `webhookEvents/{eventId}` | `type, receivedAt, processed, expireAt` (idempotency) | webhook |
| `auditLog/{id}` | `actor, action, target, before, after, at` | admin API |

Order `status` flow: `AwaitingPayment → Pending (paid / COD, to pack) → Shipped (needs courier + AWB) → Delivered`, side exits `PaymentFailed`, `Cancelled`, later `ReturnRequested → Returned`. The storefront only shows `Pending / Shipped / Delivered / Cancelled`; `AwaitingPayment` and `PaymentFailed` stay hidden from "My orders".

---

## 6. Security rules (`firestore.rules`) — tasks

- [ ] Helpers: `isSignedIn()`, `isAdmin()` (`request.auth.token.admin == true`), `isOwner(uid)`.
- [ ] **Public read:** `products` where `status == 'Active'`, `categories` where `live == true`, `testimonials` where `pub == true`, `reviews` where `status == 'published'`, `settings/{intl|home|brand|donate|amazonStats}`.
- [ ] **Owner read/write:** `users/{uid}` (only `name, phone, country, marketingOptIn` editable — use `request.resource.data.diff(resource.data).affectedKeys().hasOnly([...])`), `users/{uid}/addresses/*`, `users/{uid}/wishlist/*`, `carts/{uid}`.
- [ ] **Owner read only:** `orders/{no}` where `resource.data.uid == request.auth.uid`. **No client writes to orders, coupons, couponRedemptions, donations, counters, stats, webhookEvents, auditLog.**
- [ ] **Admin:** read/write everything except `counters`, `webhookEvents` (Functions only).
- [ ] Blocked users: Functions set custom claim `blocked: true`; rules deny writes when present.
- [ ] Validate field types/sizes on every client-writable doc (address fields ≤ 200 chars, qty 1–10, max 50 cart lines, etc.).
- [ ] Rules unit tests with `@firebase/rules-unit-testing` in CI.

## 7. Composite indexes (`firestore.indexes.json`)

- [ ] `products`: `status ASC, cats ARRAY_CONTAINS, score DESC` · `status, cats, price` · `status, createdAt DESC` · `status, featured, score DESC`
- [ ] `orders`: `uid ASC, createdAt DESC` · `status ASC, createdAt DESC` · `pay.method ASC, createdAt DESC` · `status, expiresAt` (stock-release job)
- [ ] `reviews`: `pid ASC, status ASC, createdAt DESC` · `status, createdAt DESC`
- [ ] `donations`: `status, createdAt DESC` · `coupons`: `status, until`
- [ ] `users`: `status, joinedAt DESC`

---

## 8. REST API — full list

Base URL: `https://api.<domain>/v1` (or `https://asia-south1-<project>.cloudfunctions.net/api/v1`).
Auth column: **P** public · **U** signed-in user (anonymous allowed where noted) · **A** admin claim · **W** Razorpay webhook signature.
All bodies validated with zod; errors return `{ error: { code, message, field? } }`. Every request goes through CORS allowlist + App Check + rate limiting (per IP/uid).

### 8.1 Public catalogue & content (replaces `/api/mls-data` and `data.json`)
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/bootstrap` | P | Everything the shell needs: `settings/intl`, `home`, `brand`, `donate` summary, `amazonStats`, live categories (with counts), deal product, published testimonials. Cached `s-maxage=300`. |
| GET | `/categories` | P | Live categories in order |
| GET | `/products` | P | Listing: `cat, q, minPrice, maxPrice, material[], rating4, off50, sort(pop\|rating\|price-asc\|price-desc\|new\|discount), page, limit=12` → `{items, total, facets}` |
| GET | `/products/:slug` | P | Product detail (+ published review summary) |
| GET | `/products/:slug/related` | P | Related products (same category, by score) |
| GET | `/products/:slug/reviews` | P | Published reviews, paginated |
| GET | `/search?q=` | P | Search suggestions / results |
| GET | `/testimonials` | P | Published customer stories |
| GET | `/pincode/:pin` | P | India pincode check → serviceable, COD available, delivery ETA |
| POST | `/newsletter` | P | "Festival reminders" sign-up `{email}` |
| POST | `/contact` | P | Help → Contact form |

### 8.2 Cart, coupons & pricing
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/cart/quote` | P | `{lines[{pid,v,f,qty}], coupon, country, currency, payMethod}` → server totals (port of `M.calc`), stock check per line, coupon message, free-shipping gap, COD fee (₹49, India only) |
| POST | `/coupons/validate` | P | `{code, lines, country}` → valid / reason (port of `M.couponCheck`) |
| GET | `/me/cart` | U(anon ok) | Saved cart |
| PUT | `/me/cart` | U(anon ok) | Replace cart lines |
| POST | `/me/cart/merge` | U | Merge guest/localStorage cart into account after login |

### 8.3 Auth helpers (Firebase client SDK does sign-up / login / reset / phone OTP itself)
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/link-guest` | U | After an anonymous user signs up, move their orders/cart to the new uid |
| POST | `/auth/otp/send` | P | *Only if D3 = MSG91*: send OTP to `+91XXXXXXXXXX` (rate-limited) |
| POST | `/auth/otp/verify` | P | *Only if D3 = MSG91*: verify → return Firebase **custom token** |

### 8.4 My account
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/me` | U | Profile + counts |
| PATCH | `/me` | U | Update name, phone, country, marketing opt-in |
| GET | `/me/addresses` | U | List |
| POST | `/me/addresses` | U | Add (India: 6-digit pincode, `[6-9]` 10-digit phone; international: postal code + dial code) |
| PATCH | `/me/addresses/:id` | U | Edit |
| DELETE | `/me/addresses/:id` | U | Delete |
| POST | `/me/addresses/:id/default` | U | Make default |
| GET | `/me/wishlist` | U | List (with product cards) |
| PUT | `/me/wishlist/:pid` | U | Add |
| DELETE | `/me/wishlist/:pid` | U | Remove |
| GET | `/me/orders` | U | Order history (paginated) |
| GET | `/me/orders/:no` | U | Order detail + tracking |
| POST | `/me/orders/:no/cancel` | U | Cancel while `Pending`; prepaid → Razorpay refund, COD → "Not charged"; restock |
| GET | `/me/orders/:no/invoice` | U | Invoice data (printable page; PDF optional) |
| POST | `/me/orders/:no/return` | U | Return request within 7 days of delivery (optional v1.1) |
| POST | `/products/:slug/reviews` | U | Write a review; `verified` if the user has a Delivered order with that product; lands as `pending` |

### 8.5 Checkout & payment
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/checkout/order` | U(anon ok) | `{lines, addressId \| address, coupon, country, currency, payMethod: 'razorpay'\|'cod', idemKey}` → recompute price, **reserve stock in a transaction**, take next order number, create `orders/{no}`; for `razorpay` create a Razorpay Order (amount in **subunits of the charge currency**, `receipt = orderNo`, `notes{orderNo, uid}`) and return `{orderNo, rzpOrderId, amount, currency, keyId, prefill}`; for `cod` → status `Pending`, `pay.status = 'Due on delivery'` |
| POST | `/checkout/verify` | U(anon ok) | `{orderNo, razorpay_order_id, razorpay_payment_id, razorpay_signature}` → HMAC-SHA256(`order_id + "\|" + payment_id`, key secret) check, fetch payment, mark `Paid`, status `Pending`, record coupon use, clear cart, send confirmation. Idempotent with the webhook. |
| POST | `/checkout/abandon` | U(anon ok) | Checkout modal closed / failed → release reservation, `PaymentFailed` |
| GET | `/checkout/status/:no` | U(anon ok) | Poll status for the "Order placed" page (covers webhook-only confirmations) |

### 8.6 Donations
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/donations/order` | P | One-time gift → Razorpay Order (min ₹1, preset/custom amount, in-memory-of, receipt) |
| POST | `/donations/verify` | P | Verify signature → `donations/{id}` Paid, add to `settings/donate.raised` |
| POST | `/donations/subscription` | P | Monthly gift → Razorpay **Subscription** on a plan for that amount (create plan if missing) → returns `subscription_id` for Checkout |
| POST | `/donations/subscription/:id/cancel` | P (+email token) | Donor cancels monthly gift |

### 8.7 Webhook
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/webhooks/razorpay` | W | Verify `X-Razorpay-Signature` = HMAC-SHA256(**raw body**, webhook secret); dedupe on `X-Razorpay-Event-Id` in `webhookEvents`; handle `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`, `subscription.activated`, `subscription.charged`, `subscription.halted`, `subscription.cancelled`. Always reply 200 fast. |

### 8.8 Admin API (every route: admin claim + audit log entry for writes)
**Dashboard**
| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/dashboard?range=7d\|30d\|90d\|12m` | KPIs (revenue, orders, AOV, new customers), revenue chart series, pending-to-ship count, low-stock list |
| GET | `/admin/dashboard/export.csv` | Dashboard CSV (current "ad-dash-csv") |

**Orders**
| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/orders?status=&pay=&q=&from=&to=&cursor=` | List with tabs/filters/search |
| GET | `/admin/orders/:no` | Detail incl. payment, history, messages |
| POST | `/admin/orders/:no/ship` | `{courier, awb, trackingUrl?}` → Shipped + notify customer |
| POST | `/admin/orders/:no/deliver` | → Delivered (+ COD `pay.status = Paid`) |
| POST | `/admin/orders/:no/cancel` | `{reason, refund: bool}` → Cancelled, restock, Razorpay refund if prepaid |
| POST | `/admin/orders/:no/refund` | `{amount?, reason}` full/partial refund |
| POST | `/admin/orders/:no/message` | `{text, channel: email\|sms\|whatsapp}` message the customer |
| GET | `/admin/orders/:no/invoice` | Invoice data |
| GET | `/admin/orders/export.csv` | Orders CSV |

**Products & images**
| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/products?q=&cat=&status=` | List (incl. Draft/Archived) |
| GET | `/admin/products/:id` | Detail |
| POST | `/admin/products` | Create (slug from name, unique check) |
| PATCH | `/admin/products/:id` | Edit fields, variants, images order/cover, live/featured |
| DELETE | `/admin/products/:id` | Archive (soft); `?hard=1` deletes + removes Cloudinary images if never ordered |
| PATCH | `/admin/products/:id/stock` | `{variantId, set \| delta, note}` restock / adjust |
| POST | `/admin/uploads/sign` | `{purpose: product\|category\|hero\|testimonial, entityId}` → `{signature, timestamp, apiKey, cloudName, folder, uploadPreset}` for direct browser upload |
| DELETE | `/admin/uploads` | `{publicId}` → Cloudinary destroy (also used when an image is removed from a product) |

**Categories**
| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/admin/categories` | List / create |
| PATCH / DELETE | `/admin/categories/:id` | Edit (name, slug, parent, desc, image, weightFilter) / delete (blocked if products use it) |
| PUT | `/admin/categories/order` | `{ids[]}` reorder |
| PATCH | `/admin/categories/:id/flags` | `{live?, home?, nav?, highlight?}` |

**Customers**
| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/customers?q=&filter=` | List with orders count / spent |
| GET | `/admin/customers/:uid` | Detail + addresses + orders |
| POST | `/admin/customers/:uid/block` | Disable Auth user, revoke refresh tokens, `blocked` claim |
| POST | `/admin/customers/:uid/unblock` | Re-enable |
| GET | `/admin/customers/export.csv` | CSV |

**Coupons**
| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/admin/coupons` | List / create (code unique, upper-case; "generate code") |
| PATCH / DELETE | `/admin/coupons/:code` | Edit / delete (delete only if unused, else Paused) |
| POST | `/admin/coupons/:code/toggle` | Pause / resume |

**Testimonials & reviews**
| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/admin/testimonials` | List / add |
| PATCH / DELETE | `/admin/testimonials/:id` | Edit / delete |
| POST | `/admin/testimonials/:id/publish` | Publish/hide — **rejected unless `ok` (customer consent) is true** |
| GET | `/admin/reviews?status=` | Moderation queue |
| PATCH | `/admin/reviews/:id` | `{status: published\|hidden}` |
| DELETE | `/admin/reviews/:id` | Delete |

**Donations, markets & site content**
| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/donations?type=&from=&to=` | Gifts list + totals |
| GET | `/admin/donations/export.csv` | CSV |
| PUT | `/admin/settings/donate` | `{raised, goal, families, amounts, impact}` |
| GET / PUT | `/admin/settings/intl` | Exchange rates, zone fees, free-shipping thresholds, delivery days, countries on/off |
| POST | `/admin/settings/intl/refresh-rates` | Pull live FX now |
| PUT | `/admin/settings/home` | Hero slides, deal of the day, top picks, highlight photo cycles |
| PUT | `/admin/settings/brand` | Story numbers, marketplace links, contact details |

**Admins & audit**
| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/admins` | List admins (superAdmin) |
| POST | `/admin/admins` | `{email}` grant admin claim (superAdmin) |
| DELETE | `/admin/admins/:uid` | Revoke (superAdmin) |
| GET | `/admin/audit?cursor=` | Audit log |
| GET | `/admin/newsletter/export.csv` · `/admin/contact` | Subscribers export · contact messages inbox |

---

## 9. Background functions (not called by the frontends)

**Auth triggers**
- [ ] Create `users/{uid}` (`status Active, joinedAt, ordersCount 0, spent 0`) **lazily on the first `GET /me`** — 1st-gen Auth triggers aren't offered in Mumbai (2nd gen only there). Optional: `beforeUserCreated` blocking function if you upgrade to Identity Platform.
- [ ] `onUserDeleted` → anonymise orders, delete addresses/wishlist/cart (DPDP / GDPR-friendly).

**Firestore triggers**
- [ ] `orders/{no}` onWrite → update `stats/daily_*` + `stats/totals`, customer `ordersCount/spent/lastOrderAt`, send status emails/SMS (placed, shipped with AWB, delivered, cancelled, refunded), low-stock alert to admin.
- [ ] `products/{id}` onWrite → recompute category `count`, denormalised `price/mrp/stock`, `searchText`, bust API cache, **call storefront `/api/revalidate`**.
- [ ] `categories/*`, `settings/*`, `testimonials/*` onWrite → revalidate storefront.
- [ ] `reviews/{id}` onWrite → recompute `products.site{rating,count}`.

**Scheduled (Cloud Scheduler, Asia/Kolkata)**
- [ ] `fxRates` daily 06:00 → update `settings/intl.currencies[*].rate` (skip if `manualOverride`), set `asOf`.
- [ ] `releaseStock` every 10 min → orders `AwaitingPayment` past `expiresAt`: fetch Razorpay order payments first (late success → mark paid), else `PaymentFailed` + release stock.
- [ ] `couponStatus` daily 00:05 → `Scheduled → Active` on start date, `Active → Expired` after `until` or `used >= limit`.
- [ ] `reconcilePayments` daily 02:00 → list Razorpay payments of last 48 h, fix any order missing a webhook, alert on mismatches.
- [ ] `cleanup` weekly → old anonymous users with no orders, stale guest carts.

---

## 10. Razorpay setup

**Dashboard**
- [ ] Sign up → **activate account** (KYC: PAN, GSTIN, bank account, business proof, website with policy pages).
- [ ] Use **Test mode** keys for dev, **Live** keys for prod (Settings → API Keys). Put them in Secret Manager only; the Key **ID** (not secret) also goes to App Hosting as `NEXT_PUBLIC_RAZORPAY_KEY_ID`.
- [ ] Payment methods: enable **UPI, Cards (Visa/Mastercard/RuPay/Amex), Netbanking, Wallets**. Amex and some wallets need separate activation requests.
- [ ] **Payment capture: Automatic** (Settings → Payment capture), so authorised payments capture immediately.
- [ ] **International payments:** request activation (Account & Settings → International payments). Enable the currencies the site sells in — **USD, GBP, EUR, CAD, AUD, AED, SGD** — and confirm settlement in INR. Razorpay may ask for export documents (e.g. IEC) for physical goods shipped abroad — confirm with them and your CA.
- [ ] **PayPal** (D8): link a PayPal business account under international payment methods if offered to you; else remove PayPal from checkout UI.
- [ ] **Webhooks** (Settings → Webhooks): URL `https://api.<domain>/v1/webhooks/razorpay`, a strong secret, events: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`, `subscription.activated`, `subscription.charged`, `subscription.halted`, `subscription.cancelled`. Create one webhook in test mode (dev URL) and one in live mode (prod URL).
- [ ] **Subscriptions** product: enable for monthly donations; plans are created by the API per amount (₹250 / ₹500 / … / custom).
- [ ] Checkout branding: logo `logo-dark.png`, theme colour **#B23A48**, business name "MLS Handicrafts".
- [ ] Refund policy & settlement schedule reviewed; enable **Instant refunds** if you want them.
- [ ] Optional: Razorpay **Payment Links** for manual/WhatsApp orders later.

**Code tasks**
- [ ] `lib/razorpay.ts`: client with key id/secret; `createOrder`, `fetchPayment`, `fetchOrderPayments`, `refund`, `createPlan`, `createSubscription`, `verifyPaymentSignature`, `verifyWebhookSignature` (use `crypto.timingSafeEqual`).
- [ ] Amounts: INR → paise; other currencies → cents (all 8 site currencies have 2 decimals). The charged amount must equal the server-computed `disp.total` × 100.
- [ ] Store `rate` used for conversion on the order; INR total kept for accounting.
- [ ] Storefront: load `https://checkout.razorpay.com/v1/checkout.js`, open with `{ key, order_id, amount, currency, name, description, image, prefill{name,email,contact}, notes{orderNo}, theme{color:'#B23A48'}, handler → /checkout/verify, modal.ondismiss → /checkout/abandon }`. Restrict methods per country (UPI/netbanking/wallets/COD India only — as the UI already does).
- [ ] **Remove the card-number / UPI-ID input forms** from `flow.js`: card details must only be entered inside Razorpay Checkout.
- [ ] COD: no Razorpay call; optional max COD order value and phone-verified COD to reduce RTO.
- [ ] Test cases: success, failure, user closes modal, webhook arrives before/after verify, duplicate webhook, refund full/partial, international card in USD, subscription charge.

---

## 11. Cloudinary setup

**Dashboard**
- [ ] Note **cloud name, API key, API secret** (Settings → API Keys). Secret → Firebase Secret Manager only.
- [ ] Folders: `mls/products/{productId}/`, `mls/categories/`, `mls/home/`, `mls/testimonials/`, `mls/brand/` (prefix `dev/` on the dev environment).
- [ ] Upload preset **`mls_admin_signed`** — *Signed* mode, `use_filename: false`, `unique_filename: true`, `overwrite: false`, allowed formats `jpg, jpeg, png, webp, avif`, max file size 10 MB, **incoming transformation** `c_limit,w_2400,h_2400` (stores a sane master), tags `mls`. **No unsigned presets.**
- [ ] Named transformations matching today's two sizes: `mls_s` = `c_limit,w_640,f_auto,q_auto` and `mls_l` = `c_limit,w_1400,f_auto,q_auto` (plus `mls_hero` = `w_1920`). Cut-out (white background) photos: `c_pad,b_white`; lifestyle photos: `c_fill,g_auto`.
- [ ] Settings → Security: enable **strict transformations** (only named transformations allowed) to stop transformation abuse; restrict "allowed fetch domains".
- [ ] Watch the free-plan credit limit; turn on usage alerts.

**Code tasks**
- [ ] `lib/cloudinary.ts`: `signUpload({folder, publicId?})` via `cloudinary.utils.api_sign_request({timestamp, folder, upload_preset}, API_SECRET)`; `destroy(publicId)`; `urlFor(publicId, 's'|'l'|'hero')`.
- [ ] Admin upload flow: `POST /admin/uploads/sign` → browser POSTs file to `https://api.cloudinary.com/v1_1/<cloud>/image/upload` with the signature → saves `{publicId, w, h}` into the product draft → `PATCH /admin/products/:id`.
- [ ] Removing an image or hard-deleting a product → `DELETE /admin/uploads` (destroy).
- [ ] Replace `M.readImage` (stores data-URLs in localStorage) in `admin.js` with this flow.
- [ ] Both Next.js apps: add `res.cloudinary.com` to `images.remotePatterns` (or a custom Cloudinary loader for `next/image`).
- [ ] Keep static brand assets (logos, payment logos, marketplace logos) in `mls-storefront/public/images`. Product, category, hero and testimonial images move to Cloudinary.

---

## 12. Firebase App Hosting setup (both private repos)

App Hosting builds each repo with Cloud Build and runs it on Cloud Run, with a CDN in front. **It is not available in Mumbai**, so both sites run in **`asia-southeast1` (Singapore)**; Firestore and the API stay in `asia-south1` (Mumbai).

- [ ] Prod Firebase project → **App Hosting → Create backend** twice:
  - `mls-storefront` → GitHub repo `mls-storefront`, branch `main`, root `/`, region `asia-southeast1`.
  - `mls-admin` → GitHub repo `mls-admin`, branch `main`, root `/`, region `asia-southeast1`.
  (Install the **Firebase App Hosting GitHub app** with access to the two private repos when asked.)
- [ ] Dev project: the same two backends, rolled out from a `dev` branch (or `firebase apphosting:rollouts:create` by hand).
- [ ] Each repo has an `apphosting.yaml` (common settings) plus `apphosting.<env>.yaml` overrides; the environment name is set on the backend (Backend → Settings → Environment: `production` / `development`).
- [ ] Custom domains (Backend → Settings → Domains): `www.<domain>` → mls-storefront, `admin.<domain>` → mls-admin. Add the DNS records it shows at your domain registrar.
- [ ] Add each domain (and the default `*.hosted.app` URLs) to Firebase Auth **Authorized domains** and to the API `CORS_ORIGINS`.
- [ ] Admin: `X-Robots-Tag: noindex` header (in `next.config.mjs`).
- [ ] Storefront `next.config.mjs`: drop the `/admin` rewrite (admin lives on `admin.<domain>`); add Cloudinary `remotePatterns`; security headers (CSP allowing `checkout.razorpay.com`, `api.razorpay.com`, `res.cloudinary.com`, `api.cloudinary.com`, Firebase/Google APIs, `www.google.com/recaptcha`).
- [ ] Storefront `/api/revalidate` route (POST, checks `REVALIDATE_SECRET`) → `revalidatePath`/`revalidateTag` for products, categories, home.
- [ ] `runConfig`: storefront `minInstances: 1` in production (no cold start), `maxInstances: 10`, `memoryMiB: 512`; admin `minInstances: 0`.

**Environment variables** (in `apphosting.<env>.yaml`; `NEXT_PUBLIC_*` need `BUILD` + `RUNTIME`)

| Variable | Storefront | Admin | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` … `_APP_ID` | ✓ | ✓ | web app config (public). App Hosting also injects `FIREBASE_WEBAPP_CONFIG` automatically. |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` | ✓ | ✓ | App Check |
| `NEXT_PUBLIC_API_BASE_URL` | ✓ | ✓ | `https://api.<domain>/v1` |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | ✓ | – | key **id** only |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | ✓ | ✓ | building image URLs |
| `NEXT_PUBLIC_SITE_URL` | ✓ | – | canonical URLs, sitemap |
| `NEXT_PUBLIC_STORE_URL` | – | ✓ | "View store" links |
| `REVALIDATE_SECRET` | ✓ (secret) | – | Secret Manager: `firebase apphosting:secrets:set revalidate-secret` |

Never add: Razorpay key secret, webhook secret, Cloudinary API secret, service-account JSON.

---

## 13. Data migration & seeding (`mls-backend/scripts`)

- [ ] `migrate-images.ts`: upload every photo in `mls-storefront/public/images/p/pNN/*l.webp` (the 1400 px masters) plus category/hero/brand photos used by `data.json` to Cloudinary (`mls/products/{productId}/01` …), keep `lifestyle` flag from `ph`, write a mapping file `image-map.json`.
- [ ] `seed.ts` (`--project dev|prod`, idempotent): from `lib/mls/data.json` import **products** (67; move per-product `stock` onto variants, images → publicIds from the map, `amazon{rating,reviews}`), **categories** (9), **coupons** (review which are real), **testimonials** (5, with consent `ok`), **settings** (`intl`, `home` from `hero/cycle/deal/top/gift/authImg`, `brand`, `donate`, `amazonStats` from `stats`), and set `counters/orders.next = 10509`.
- [ ] **Do not import** sample `customers`, `orders`, `addrs`, `cart`, `wish`, `user`, `donations`, or the sample dashboard KPIs.
- [ ] `set-admin.ts --email you@…` → sets `admin: true, superAdmin: true` claim.
- [ ] Afterwards, `tools/gen_data.py` stops being the source of truth — catalogue edits happen in the admin. Keep the script only for bulk imports from future Amazon exports (add an `--to-firestore` mode or feed `seed.ts`).

---

## 14. Frontend integration tasks

The UI is a vanilla-JS engine (`lib/mls/*.js`) over an in-memory store `M.S` persisted to `localStorage`. Swap the store underneath, screen by screen.

**Shared (both repos)**
- [ ] `lib/firebase.js` (init app, Auth, App Check) and `lib/api.js` (fetch wrapper: base URL, attaches `Authorization: Bearer <idToken>` and App Check token, JSON errors → toasts).
- [ ] `core.js`: replace `localStorage` load/save of `mls-store-v4` with `/bootstrap` + per-screen API calls; keep `localStorage` only for UI prefs (country/currency, guest cart before login).
- [ ] Port `M.calc` usage: keep it for instant preview, but always show the `/cart/quote` result at checkout.
- [ ] Remove "Reset demo" buttons (footer + admin sidebar) and the sample-data paths.
- [ ] Image helper `M.img(publicId, size)` → Cloudinary URL; update tiles, gallery, zoom viewer, hero, cycles.

**Storefront**
- [ ] Home/listing/product/search → `/bootstrap`, `/products`, `/products/:slug`, `/related`, `/reviews`, `/search`.
- [ ] Pincode check → `/pincode/:pin`; newsletter → `/newsletter`; contact page → `/contact`.
- [ ] Log in / sign up / forgot / OTP screens → Firebase Auth (`createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `sendPasswordResetEmail`, `signInWithPhoneNumber` + invisible reCAPTCHA); anonymous auth for guests; `/me/cart/merge` + `/auth/link-guest` after login.
- [ ] Account: orders, order detail/tracking, cancel, invoice, wishlist, addresses, profile → `/me/*`.
- [ ] Checkout → `/checkout/order` → Razorpay Checkout → `/checkout/verify` → `#/order/<no>` (poll `/checkout/status/:no`). COD path skips Razorpay.
- [ ] Write a review → `POST /products/:slug/reviews`.
- [ ] Donate page → `/donations/order|verify|subscription`; keep the 80G line hidden unless MLS can legally issue 80G receipts.
- [ ] Delete `app/api/mls-data/route.js` once the admin no longer reads it.
- [ ] SEO follow-up (strongly recommended): move product/category pages from `#/` hash routes to real App Router routes (`app/p/[slug]`, `app/c/[category]`) rendered on the server from the API, plus `sitemap.xml`, `robots.txt`, product JSON-LD. Hash routes aren't indexed by Google.

**Admin**
- [ ] Login screen (email/password) → check `getIdTokenResult().claims.admin`, otherwise sign out with "Not an admin".
- [ ] `components/MlsApp.js`: stop loading `/api/mls-data` from the shop → load from `/bootstrap` + admin endpoints.
- [ ] Wire every `M.on['ad-*' | 'ao-*' | 'ap-*' | 'ac-*' | 'acu-*' | 'acp-*' | 'at-*' | 'mk-*' | 'dn-*']` handler in `admin.js` to the matching §8.8 endpoint (ship, deliver, cancel, message, product save/delete/stock, image upload, category reorder/flags, block/unblock, coupon CRUD/toggle, testimonial publish, markets save, donate save, CSV exports).
- [ ] Optimistic UI + error toasts; disable buttons while requests run.
- [ ] Remove `next.config.mjs` borrowing of shop images/data once images are on Cloudinary.

---

## 15. Testing

- [ ] Unit: `pricing.ts` — same outputs as `M.calc` for the sample carts (INR & USD, coupons with scope/cap/min, free-shipping edges, COD fee).
- [ ] Rules tests: anonymous/user/other-user/admin/blocked against every collection.
- [ ] Integration (emulators): checkout reserve → verify → stock & counters; concurrent last-item purchase (only one wins); webhook-first vs verify-first; cancel + refund; coupon limit race.
- [ ] Razorpay test mode end-to-end on the dev App Hosting backend (UPI success/failure test VPAs, test cards, international test card).
- [ ] Load: 50 concurrent `/products` and `/cart/quote` requests; check cold starts.

## 16. Go-live checklist

- [ ] Prod Firebase: rules + indexes deployed, backups/PITR on, budget alerts, App Check **enforced**.
- [ ] Razorpay **live** keys + live webhook + international payments approved; one real ₹1 test payment and refund.
- [ ] Cloudinary strict transformations on; all product images migrated and loading.
- [ ] Admin account(s) created with claims; demo accounts removed.
- [ ] Replace every **[bracketed]** placeholder (GSTIN, delivery windows, courier, returns, duties/LUT text) and sample FX/shipping amounts.
- [ ] Legal pages live; cookie/consent notice if you use analytics.
- [ ] Monitoring alerts: function errors, webhook failures, payment reconciliation mismatches, low stock.
- [ ] App Hosting custom domains live with HTTPS, `minInstances: 1` on storefront, `noindex` on admin.

---

## 17. Suggested build order (milestones)

1. **M1 – Foundations (backend repo):** Firebase projects, Firestore/Auth/Functions config, secrets, emulators, CI, `api` skeleton with auth/admin/App Check middleware, rules + tests.
2. **M2 – Catalogue:** data model, image migration to Cloudinary, seed script, public endpoints (§8.1), storefront reads from API, revalidation.
3. **M3 – Admin catalogue:** admin login + claims, products/categories/images/coupons/testimonials/markets/home endpoints and UI wiring.
4. **M4 – Accounts:** Firebase Auth screens, profile/addresses/wishlist/cart sync, guest (anonymous) flow.
5. **M5 – Checkout & payments:** pricing port, `/cart/quote`, order creation with stock reservation, Razorpay Checkout, verify, webhook, COD, stock release + reconciliation jobs.
6. **M6 – Order operations:** admin orders (ship/deliver/cancel/refund/message), customer cancel, invoices, notifications, dashboard stats, CSV exports, customers block/unblock.
7. **M7 – Donations, reviews, FX job, newsletter/contact.**
8. **M8 – Hardening & launch:** load/security testing, SEO routes, go-live checklist (§16).
