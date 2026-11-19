require("./src/config/env");

module.exports = {
  apps: [
    {
      name: "iib-nak",
      script: "src/index.js",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      env: {
        NODE_ENV: "production",
        BOT_TOKEN: process.env.BOT_TOKEN,
        BOT_ADMIN_IDS: process.env.BOT_ADMIN_IDS,
        MONGO_URI: process.env.MONGO_URI,
        REDIS_URL: process.env.REDIS_URL,
        PORT: process.env.PORT || "3000",
        VISIT_DELAY_MS: process.env.VISIT_DELAY_MS || "3000",
        BROWSER_CHANNEL: process.env.BROWSER_CHANNEL || "chromium",
      },
    },
  ],
};
