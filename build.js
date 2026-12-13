const fs = require("fs");

fs.mkdirSync("dist", { recursive: true });
let html = fs.readFileSync("index.html", "utf8");

const keys = [
  "FIREBASE_API_KEY",
  "FIREBASE_STORAGE_BUCKET",
  "FIREBASE_SENDER_ID",
  "FIREBASE_APP_ID",
];

for (const key of keys) {
  if (!process.env[key]) {
    throw new Error(`Missing environment variable: ${key}`);
  }
  html = html.replaceAll(`__${key}__`, process.env[key].trim());
}

fs.writeFileSync("dist/index.html", html);
console.log("PATS built cleanly into dist/index.html");
