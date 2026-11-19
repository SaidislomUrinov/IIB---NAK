const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "../..");
const envFile = fs.existsSync(path.join(projectRoot, ".env"))
  ? ".env"
  : ".env.example";
require("dotenv").config({ path: path.join(projectRoot, envFile) });

const REQUIRED_VARS = ["BOT_TOKEN", "MONGO_URI", "REDIS_URL"];

for (const key of REQUIRED_VARS) {
  if (!process.env[key]) {
    throw new Error(`Environment variable ${key} is required but missing`);
  }
}

module.exports = {
  BOT_TOKEN: process.env.BOT_TOKEN,
  BOT_ADMIN_IDS: (process.env.BOT_ADMIN_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[1-9][0-9]*$/.test(id))
    .map(Number)
    .filter(Number.isSafeInteger),
  MONGO_URI: process.env.MONGO_URI,
  REDIS_URL: process.env.REDIS_URL,
  PORT: Number(process.env.PORT) || 3000,
  VISIT_DELAY_MS: Number(process.env.VISIT_DELAY_MS) || 3000,
  BROWSER_CHANNEL: process.env.BROWSER_CHANNEL || "chrome",
};
