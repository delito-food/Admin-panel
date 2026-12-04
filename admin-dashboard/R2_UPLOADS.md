# Admin panel image uploads → Cloudflare R2

Every upload in the admin panel now goes to the R2 bucket `platoos-media` and is
served from `https://media.delitocdn.live` by the `platoos-media` Worker
(see `../r2-migration/README.md`). Nothing is uploaded to Cloudinary or Firebase
Storage any more. Old links keep working as before.

## What changed

| Page | Before | Now | R2 folder |
|---|---|---|---|
| Hero banners | Cloudinary (browser) | R2, direct from browser | `image/upload/v…/hero_banners/` |
| Campaigns → banner image | Cloudinary (browser) | R2, direct from browser | `image/upload/v…/campaign_banners/` |
| Menu management → item image | Cloudinary (browser) | R2, direct from browser | `image/upload/v…/menu_images/<vendorId>/` |
| Menu management → bulk image upload | Cloudinary (browser) | R2, direct from browser | `image/upload/v…/menu_images/<vendorId>/` |
| Verification → shop photos → replace | Firebase Storage (server) | R2, from the server | `image/upload/v…/vendor_profiles/<vendorId>/` |
| Launch screens → animation + backup image | Firebase Storage (server) | R2, from the server | `raw/upload/v…/launch_screens/` (animation), `image/upload/v…/launch_screens/` (image) |

Keys keep the `image|raw/upload/v<seconds>/…` shape because the Worker only
serves those paths.

New files:
- `src/lib/r2.ts`: R2 signing (AWS SigV4 with node:crypto, no new npm packages) and server upload
- `src/app/api/uploads/presign/route.ts`: admin-only; returns a 10-minute signed upload URL
- `src/lib/upload-client.ts`: `uploadImageToR2(file, purpose)` used by the pages

Browser uploads go straight to R2 with a signed URL, so Vercel's 4.5 MB request
limit doesn't apply. Size and type are part of the signature, so R2 rejects a
file that differs from what the server approved. Limits: hero banner 10 MB,
campaign banner and menu image 8 MB.

## Setup (once)

### 1. R2 API token
You can reuse the token from `r2-migration/.env` (Object Read & Write on
`platoos-media`). Or create a new one: R2 → Manage API tokens → Create →
**Object Read & Write**, bucket `platoos-media`.

### 2. Vercel environment variables
Vercel → admin project → Settings → Environment Variables (Production, Preview, Development):

| Name | Value |
|---|---|
| `R2_ACCOUNT_ID` | your Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | token Access Key ID |
| `R2_SECRET_ACCESS_KEY` | token Secret Access Key |
| `R2_BUCKET` | `platoos-media` |
| `MEDIA_BASE_URL` | `https://media.delitocdn.live` |

Add the same lines to `.env.local` for local runs.

### 3. CORS rule on the bucket (required for browser uploads)
R2 → `platoos-media` → Settings → **CORS Policy** → Edit → paste:

```json
[
  {
    "AllowedOrigins": [
      "https://admin-panel-green-beta.vercel.app",
      "http://localhost:3000"
    ],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```
If the admin panel has a custom domain, add it to `AllowedOrigins`.
Without this rule, browser uploads fail with "Upload to storage was blocked".

### 4. Deploy and test
Deploy the admin panel, then upload one image on each page above. The saved URL
should start with `https://media.delitocdn.live/`. Open it, and in DevTools →
Network the response header `x-media-source` should be `r2`.

## Important: rollback
`npm run rollback:apply` in `r2-migration` rewrites every
`media.delitocdn.live` link back to Cloudinary. Images uploaded after this
change exist **only in R2**, so a full rollback would break them. Use the
Worker switch (level 2 in the migration README) instead. If you ever do need
the full rollback, exclude the new uploads first.
