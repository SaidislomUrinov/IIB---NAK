const { mainMenu, bottomMenu } = require('../keyboards');

async function startHandler(ctx) {
  await ctx.reply(
    [
      '🧪 <b>Sayt QA tekshiruvi</b>',
      '',
      'Siz bergan sahifaning yuklanishini tekshiring. So‘rovlar belgilangan vaqt oralig‘iga teng taqsimlanadi.',
      '',
      'Quyidagi menyudan test boshlang yoki joriy holatni ko‘ring.',
    ].join('\n'),
    { reply_markup: bottomMenu, parse_mode: 'HTML' },
  );
  await ctx.reply('Kerakli bo‘limni tanlang:', { reply_markup: mainMenu });
}

module.exports = { startHandler };
