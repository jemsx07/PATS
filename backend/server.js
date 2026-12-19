try {
  require("dotenv").config();
} catch (_) {}

const express = require("express");

const app = express();
app.use(express.json());

// Allow Netlify dashboard and local testing
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// 5-minute cache for Metered TURN credentials
let cachedIceServers = [];
let iceCacheExpiresAt = 0;

function normalizeMeteredDomain(raw) {
  let domain = String(raw || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
  if (domain && !domain.includes(".")) {
    domain = `${domain}.metered.live`;
  }
  return domain;
}

function resolveFirebaseConfig() {
  const storageBucket = (process.env.FIREBASE_STORAGE_BUCKET || "").trim();
  const inferredProjectId = storageBucket
    .replace(/^gs:\/\//i, "")
    .replace(/\.(firebasestorage\.app|appspot\.com)$/i, "");

  const projectId = (process.env.FIREBASE_PROJECT_ID || inferredProjectId || "").trim();
  const authDomain = (
    process.env.FIREBASE_AUTH_DOMAIN ||
    (projectId ? `${projectId}.firebaseapp.com` : "")
  ).trim();
  const messagingSenderId = (
    process.env.FIREBASE_MESSAGING_SENDER_ID ||
    process.env.FIREBASE_SENDER_ID ||
    ""
  ).trim();

  return {
    apiKey: (process.env.FIREBASE_API_KEY || "").trim(),
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId: (process.env.FIREBASE_APP_ID || "").trim(),
  };
}

async function fetchMeteredIceServers() {
  const domain = normalizeMeteredDomain(process.env.METERED_DOMAIN);
  const apiKey = (process.env.METERED_API_KEY || "").trim();

  if (!domain || !apiKey) return [];

  if (cachedIceServers.length > 0 && Date.now() < iceCacheExpiresAt) {
    return cachedIceServers;
  }

  try {
    const url = `https://${domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}`;
    const turnRes = await fetch(url);
    if (!turnRes.ok) {
      const errText = await turnRes.text().catch(() => "");
      console.error(`Metered TURN HTTP ${turnRes.status}:`, errText);
      return [];
    }

    const data = await turnRes.json();
    if (Array.isArray(data) && data.length > 0) {
      cachedIceServers = data;
      iceCacheExpiresAt = Date.now() + 5 * 60 * 1000;
      return cachedIceServers;
    }
  } catch (err) {
    console.error("Metered TURN fetch failed:", err.message);
  }

  return [];
}

app.get("/", (req, res) => {
  res.json({ status: "ok", service: "PATS Backend" });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok", uptime: Math.floor(process.uptime()) });
});

app.get("/api/config", async (req, res) => {
  const [firebaseConfig, iceServers] = await Promise.all([
    Promise.resolve(resolveFirebaseConfig()),
    fetchMeteredIceServers(),
  ]);

  res.json({
    ...firebaseConfig,
    iceServers,
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`PATS backend running on port ${PORT}`);
});
