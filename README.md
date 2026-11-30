# SPHENO — Your world. Every direction.

Spherical-panorama sharing platform. Sign in with Google, publish **one** panorama per account, explore others' panoramas in a Three.js 360° viewer.

> **Status honesty:** all code was written and statically checked (syntax, imports/exports, duplicate IDs, secret scan). It has **not** been run against real Firebase/ImageKit/Vercel credentials. In particular, **TIFF support is implemented but NOT yet verified end-to-end** (conversion → ImageKit upload → Firestore → 360° viewing). Use the test steps below before relying on it.

## Features
- Google sign-in (Firebase Auth, local persistence), cinematic login (single image, CSS/SVG cracks, 10 s time-based restoration, low-intensity flicker ≤ 3 Hz, `prefers-reduced-motion` honoured, no replay for returning users)
- Home, Explore (title search, newest first, query limit 48 + "Show more", skeletons, empty/error states), Viewer, Upload, Profile
- Three.js inward-facing sphere viewer: drag, wheel/pinch zoom, keyboard, reset, auto-rotate, fullscreen (hidden where unsupported), share link
- Upload: JPG/PNG/WebP (max 25 MB) and **TIFF/TIF (max 60 MB)** converted in-browser to WebP (JPEG fallback) before upload
- One panorama per account, enforced by Firestore rules + server check

## Stack
HTML, CSS, vanilla JS ES modules · Firebase Auth + Firestore 10.12.2 (CDN) · Three.js 0.160.0 (CDN) · UTIF.js 3.1.0 (CDN, TIFF decoding, loaded only when a TIFF is chosen) · ImageKit · Vercel.

## Structure
`index/login/explore/viewer/upload/profile.html`, `css/*.css`, `js/*.js` (`tiff.js` is the TIFF converter; `panorama.js` the Three.js viewer), `api/imagekit-auth.js`, `firestore.rules`, `firestore.indexes.json`, `vercel.json`, `.env.example`.

## Setup
1. **Firebase**: create a project → add a Web app → paste config into `js/firebase-config.js`.
2. **Google auth**: Authentication → Sign-in method → enable Google. Add your Vercel domain and `localhost` under Authorized domains.
3. **Firestore**: create a database, then deploy rules and index: `firebase deploy --only firestore:rules,firestore:indexes` (or paste `firestore.rules` in the console and create the `public ASC + createdAt DESC` index on `submissions`).
4. **ImageKit**: create an account; copy public key, private key. The rules require image URLs starting with `https://ik.imagekit.io/` — edit the regex in `firestore.rules` if you use a custom domain.
5. **Vercel env vars** (see `.env.example`): `FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, optional `ALLOWED_ORIGIN`. Never commit them.
6. **Images**: `assets/images/login-world.webp` and `default-cover.webp` are generated placeholders. Replace with your own landscape photos (login image: dark enough for text, ~1920×1080).
7. **Local dev**: `npx vercel dev` (serves static files and `/api`). A plain static server works for everything except uploads.
8. **Deploy**: push to Git, import in Vercel, set env vars.

## Upload flow
Select file → validate (type/size; TIFF by header bytes, not MIME) → (TIFF only) decode + convert to WebP → preview, optional 360° preview, aspect warning (non-2:1) → confirm dialog → `/api/imagekit-auth` (Firebase ID token verified server-side, rate-limited, refuses if submission exists) → upload to ImageKit with progress → write `submissions/{uid}`. If the Firestore write fails after upload, the uploaded URL is kept in memory so **Retry only re-saves** (no duplicate upload).

## TIFF details
- Accepts `.tif/.tiff` with any reported MIME; header must be a valid classic TIFF (BigTIFF rejected).
- Decoder supports uncompressed, LZW, Deflate, PackBits. JPEG-in-TIFF and some exotic layouts will fail with a clear message.
- EXIF-style orientation tag is applied. Output WebP quality 0.92, lowered stepwise only if the result exceeds the 25 MB ImageKit limit.
- Width is capped at `CONFIG.MAX_OUTPUT_WIDTH` (8192) and pixels at 150 MP (`js/utils.js`) so browsers don't run out of memory. Larger TIFFs are downscaled/refused with a message.
- Decoding a 60 MB TIFF needs a lot of RAM (hundreds of MB); low-memory phones may fail.

## One-submission restriction
`submissions/{uid}` uses the UID as document ID. Rules allow **create** only when `auth.uid == uid`, the doc doesn't exist, fields match an exact whitelist with type/length checks, `status=='published'`, `public==true`, `createdAt==request.time`. **Update and delete are denied**, so no overwrite, replacement, owner change, or slot recovery. The API also returns 409 if one exists.

## Known limitations
- ImageKit signatures cover only token+expire, so the upload **folder cannot be cryptographically restricted**; the client sends `/spheno/{uid}` but a malicious signed-in user could pick another folder (tokens expire in 5 min, one active submission check, rate limit applies). Files uploaded but never published (orphans) are not auto-deleted; clean via ImageKit dashboard.
- Rate limiting is in-memory per serverless instance (best effort).
- Ownership of an ImageKit URL isn't verified by rules beyond the URL prefix.
- Search is client-side over the newest 48 panoramas.
- Users can't edit or delete their panorama (by design in V1).
- Profile avatars come from Google URLs and may expire.

## Test steps
1 Sign in with Google (animation plays once, success card) · 2 refresh `login.html` (recognized state, no replay) · 3 sign out; open `upload.html` (redirects to login) · 4 upload a 2:1 JPG · 5 try again (see "already shared") · 6 with a second account upload a **TIFF** (watch conversion status, preview, publish, open viewer, drag/zoom/fullscreen) · 7 copy link in a private window · 8 try a 70 MB TIFF, a renamed `.txt`→`.tif`, a failed upload (offline) · 9 attempt a second `setDoc` from the console (must be denied).

## AI-assisted development disclosure
This project was generated with AI assistance (Claude) and must be reviewed and tested by its maintainer.
