# MLS Handicrafts — steps only you can do

Work through these in order. Tick each box as you go. Commands are for **PowerShell** on Windows, run from
`C:\Users\annsh\Documents\mls`. When a step says "send me", paste the error or value into the chat.

---

## Start today (approval takes days)

- [ ] **Razorpay:** sign up at dashboard.razorpay.com and start KYC (business PAN, GSTIN, bank account, address proof).
      Then ask for **International payments** (Account & Settings → International payments). They may ask for an IEC (export code) for goods shipped abroad.
- [ ] **Cloudinary:** sign up at cloudinary.com (free plan). Note the **cloud name** (shown on the dashboard).
- [ ] **Domain:** decide the domain (e.g. `mlshandicrafts.com`) and make sure you can edit its DNS records.

---

## 1. Install tools on your PC (once)

- [ ] **Node.js 22 LTS**: nodejs.org. Check with `node -v` (should be v22).
- [ ] **Java 21** (needed by the local Firebase emulators): adoptium.net → Temurin 21 (Windows .msi). Check with `java -version`.
- [ ] **Firebase CLI**: `npm install -g firebase-tools`, then `firebase login`.
- [ ] **Google Cloud CLI**: cloud.google.com/sdk/docs/install. Then run `gcloud auth application-default login` (lets the seed script write to your Firestore).

## 2. Create the Firebase projects (console.firebase.google.com)

Create **two** projects with exactly these IDs: `mls-handicrafts-dev` and `mls-handicrafts-prod`.
If an ID is taken, pick another and **send me the IDs**: I'll update `.firebaserc`, the `.env.<id>` files and the `apphosting.*.yaml` files.
Google Analytics is optional; you can turn it off.

For **each** project:
- [ ] **Upgrade to Blaze** (bottom-left ⚙ → Usage and billing → Modify plan). Add a card.
- [ ] **Budget alert**: console.cloud.google.com → Billing → Budgets & alerts → Create budget (e.g. ₹1,000/month, alerts at 50/90/100%).
- [ ] **Firestore**: Build → Firestore Database → Create database → **Native/Standard mode** → location **asia-south1 (Mumbai)** → *Start in production mode*.
      ⚠ The location can never be changed later.
- [ ] **Authentication**: Build → Authentication → Get started → Sign-in method → enable **Email/Password**, **Phone** and **Anonymous**.
      Dev project only: Phone → *Phone numbers for testing* → add `+91 9999999999`, code `123456`.
- [ ] **Web apps**: ⚙ Project settings → General → *Your apps* → Add app → Web (</>).
      Register **`mls-storefront`**, then **`mls-admin`**. Don't tick "Firebase Hosting".
      From each app's config, copy **apiKey**, **appId** and **messagingSenderId** into that repo's
      `apphosting.development.yaml` (dev project) or `apphosting.production.yaml` (prod project), replacing the `REPLACE` values.

## 3. Test the backend on your PC

```powershell
cd C:\Users\annsh\Documents\mls\mls-backend\functions
npm install
npm test               # 616 tests: pricing must match the shop exactly
npm run test:rules     # security rules against the Firestore emulator (the first run downloads it)
```
- [ ] Both commands end with all tests passed. If not, **send me** the output.

Try the API locally (optional):
```powershell
npm run serve            # leave this running; emulator UI: http://localhost:4000
# in a second PowerShell window, same folder:
npm run seed:emulator
```
Open http://127.0.0.1:5001/demo-mls/asia-south1/api/v1/bootstrap: you should see your 67 products as JSON.

## 4. Put the backend on GitHub

- [ ] On github.com create a **private** repo named `mls-backend` (no README).
```powershell
cd C:\Users\annsh\Documents\mls\mls-backend
git init -b main
git add .
git commit -m "Backend: Firebase config, rules, API milestone 1-2"
git remote add origin https://github.com/<your-username>/mls-backend.git
git push -u origin main
```

## 5. Deploy the backend to the dev project

```powershell
cd C:\Users\annsh\Documents\mls\mls-backend
firebase use dev
cd functions
npm run deploy:dev
```
- [ ] The first deploy asks to enable some Google APIs (say yes) and how long to keep old builds (accept the default).
- [ ] Load the catalogue: `npm run seed -- --project mls-handicrafts-dev`
- [ ] Check in the browser:
  - https://mls-handicrafts-dev.web.app/v1/health shows `"ok":true`
  - https://mls-handicrafts-dev.web.app/v1/bootstrap shows your products
- [ ] **Make yourself admin**: Firebase console (dev) → Authentication → Users → *Add user* (your email + a strong password), then:
  ```powershell
  npm run set-admin -- --project mls-handicrafts-dev --email you@example.com --super
  ```

## 6. Put both websites on GitHub (private)

Both folders are already git repos, but they have uncommitted changes. Commit those first.
- [ ] On github.com create **private** repos `mls-storefront` and `mls-admin` (no README).
```powershell
cd C:\Users\annsh\Documents\mls\mls-storefront
git add .
git commit -m "Add Firebase App Hosting config"
git remote add origin https://github.com/<your-username>/mls-storefront.git
git push -u origin main

cd ..\mls-admin
git add .
git commit -m "Add Firebase App Hosting config"
git remote add origin https://github.com/<your-username>/mls-admin.git
git push -u origin main
```
(If `git push` says the branch is `master`, use `git branch -M main` first.)

## 7. Create the two App Hosting backends (dev project)

Firebase console (dev) → Build → **App Hosting** → *Get started*:
- [ ] Region **asia-southeast1 (Singapore)**. Mumbai isn't offered for App Hosting.
- [ ] Connect GitHub → install the **Firebase App Hosting** GitHub app → give it access to `mls-storefront` and `mls-admin`.
- [ ] Repo `mls-storefront`, root directory `/`, live branch `main`, automatic rollouts **on**, backend name **`mls-storefront`**.
- [ ] Repeat: repo `mls-admin`, backend name **`mls-admin`**.
- [ ] For each backend: *Settings → Environment* → set the environment name to **`development`** (so `apphosting.development.yaml` is used).
- [ ] Wait for the first rollouts. If a build fails, **send me** the build log (Rollouts → the failed one → *View logs*).
- [ ] **Send me** the two URLs (they end in `.hosted.app`). I'll put them into:
      `ADMIN_URL` (shop), `STORE_URL` (admin), the API's `CORS_ORIGINS`, and the list in step 8.

## 8. Allow the new addresses

- [ ] Firebase console (dev) → Authentication → Settings → **Authorized domains** → add both `*.hosted.app` addresses.
- [ ] After I update the files: `git pull` in each repo, then `npm run deploy:dev` in `mls-backend\functions`.

---

## Later (I'll remind you at each milestone)

- **Production:** repeat steps 5, 7 and 8 on `mls-handicrafts-prod` (environment name `production`, `npm run deploy:prod`, `npm run seed -- --project mls-handicrafts-prod --yes`).
- **Custom domains:** App Hosting → backend → Settings → Domains: `www.<domain>` → mls-storefront, `admin.<domain>` → mls-admin.
  Hosting → Add custom domain: `api.<domain>` (prod project). Add the DNS records it shows at your registrar.
- **Secrets (M3–M5):** `firebase functions:secrets:set RAZORPAY_KEY_SECRET` etc. Each time, I'll tell you exactly which ones.
- **Razorpay webhooks, Cloudinary upload preset, App Check:** steps come with the milestone that uses them.

## Notes

- Never paste secret keys (Razorpay key secret, Cloudinary API secret) into chat, GitHub or the `apphosting*.yaml` files. Only the `firebase … secrets:set` commands should ever see them.
- Coupons were imported from the demo with usage counts reset to 0. Review them in the admin before launch.
- The sample customers and orders from the demo were **not** imported. Order numbers continue from **MLS-10509**.
