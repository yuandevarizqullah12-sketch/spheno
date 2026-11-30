// Vercel serverless function (Node 18+). Issues short-lived ImageKit upload credentials to signed-in Firebase users.
const crypto = require('crypto');
const ALLOWED = ['image/webp', 'image/jpeg', 'image/png']; // TIFF is converted in the browser and never reaches ImageKit
const MAX_BYTES = 25 * 1024 * 1024;
const hits = new Map(); // best-effort per-instance rate limit

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed.' }); }
  const { FIREBASE_API_KEY, FIREBASE_PROJECT_ID, IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, ALLOWED_ORIGIN } = process.env;
  if (!FIREBASE_API_KEY || !FIREBASE_PROJECT_ID || !IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY) return res.status(500).json({ error: 'Server is not configured.' });
  if (ALLOWED_ORIGIN && req.headers.origin && req.headers.origin !== ALLOWED_ORIGIN) return res.status(403).json({ error: 'Origin not allowed.' });

  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return res.status(401).json({ error: 'Sign in required.' });
  const { mime, size } = req.body || {};
  if (!ALLOWED.includes(mime)) return res.status(400).json({ error: 'Unsupported image type.' });
  if (!Number.isInteger(size) || size <= 0 || size > MAX_BYTES) return res.status(400).json({ error: 'Invalid file size.' });

  try {
    // Verify the Firebase ID token server-side (Identity Toolkit); the UID comes from here, never from the client.
    const v = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: m[1] }) });
    if (!v.ok) return res.status(401).json({ error: 'Invalid or expired session.' });
    const uid = (await v.json()).users?.[0]?.localId;
    if (!uid) return res.status(401).json({ error: 'Invalid session.' });

    const now = Date.now(), recent = (hits.get(uid) || []).filter((t) => now - t < 600000);
    if (recent.length >= 6) return res.status(429).json({ error: 'Too many upload attempts. Try again in a few minutes.' });
    hits.set(uid, [...recent, now]);

    // One submission per account: refuse authorization if it already exists.
    const d = await fetch(`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/submissions/${uid}`, { headers: { Authorization: 'Bearer ' + m[1] } });
    if (d.status === 200) return res.status(409).json({ error: 'You have already shared your sphere.' });
    if (d.status !== 404) return res.status(502).json({ error: 'Could not verify your submission status.' });

    const token = crypto.randomUUID(), expire = Math.floor(Date.now() / 1000) + 300;
    const signature = crypto.createHmac('sha1', IMAGEKIT_PRIVATE_KEY).update(token + expire).digest('hex');
    return res.status(200).json({ token, expire, signature, publicKey: IMAGEKIT_PUBLIC_KEY });
  } catch (e) {
    return res.status(500).json({ error: 'Upload authorization failed.' });
  }
};
