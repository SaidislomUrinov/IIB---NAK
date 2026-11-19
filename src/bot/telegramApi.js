const { Api } = require('grammy');
const { BOT_TOKEN } = require('../config/env');

// Long-running browser jobs use a standalone API client so they do not retain
// a conversation replay context after the Telegram update has completed.
module.exports = new Api(BOT_TOKEN);
