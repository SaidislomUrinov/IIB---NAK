const { InlineKeyboard, Keyboard } = require('grammy');

const mainMenu = new InlineKeyboard()
  .text('🧪 Yangi test', 'new_session')
  .text('📊 Test jarayoni', 'status_session');

const bottomMenu = new Keyboard().text('🏠 Bosh menu').resized().persistent();
const cancelInputMenu = new InlineKeyboard().text('❌ Bekor qilish', 'cancel_new_session_step');

const confirmMenu = new InlineKeyboard()
  .text('✅ Tasdiqlash', 'confirm_session')
  .text('❌ Bekor qilish', 'cancel_session');

const controlMenuRunning = new InlineKeyboard()
  .text('⏸ Pauza', 'pause_session')
  .text('🛑 To‘xtatish', 'stop_session');

const controlMenuPaused = new InlineKeyboard()
  .text('▶️ Davom ettirish', 'resume_session')
  .text('🛑 To‘xtatish', 'stop_session');

module.exports = { mainMenu, bottomMenu, cancelInputMenu, confirmMenu, controlMenuRunning, controlMenuPaused };
