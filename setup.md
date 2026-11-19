# Ishga tushirish bo'yicha qo'llanma

## 1. Talab qilinadigan dasturlar
- Node.js (v18 yoki undan yuqori)
- MongoDB (lokal yoki server)
- Redis (lokal yoki server)

## 2. MongoDB va Redisni ishga tushirish
```bash
sudo systemctl start mongod
sudo systemctl start redis-server
```
(yoki Docker orqali: `docker run -d -p 27017:27017 mongo` va `docker run -d -p 6379:6379 redis`)

## 3. Telegram bot yaratish
- Telegram'da [@BotFather](https://t.me/BotFather) orqali yangi bot yarating
- Bot tokenini oling (masalan: `123456:ABC-DEF...`)

## 4. Loyihani o'rnatish
```bash
cd "/home/saidweb/Desktop/IIB - NAK"
npm install
npx playwright install chromium
```

## 5. `.env` faylini yaratish
`.env.example`dan nusxa oling:
```bash
cp .env.example .env
```
Va quyidagi qiymatlarni to'ldiring:
```
BOT_TOKEN=<BotFather'dan olingan token>
BOT_ADMIN_IDS=
MONGO_URI=mongodb://127.0.0.1:27017/iib-nak
REDIS_URL=redis://127.0.0.1:6379
PORT=3000
VISIT_DELAY_MS=3000
BROWSER_CHANNEL=chromium
```
Bot ishga tushadigan kompyuterda Google Chrome o‘rnatilgan bo‘lishi kerak. Chrome bo‘lmasa, `BROWSER_CHANNEL=chromium` deb yozing; bunda Playwright o‘zining Chromium brauzeridan foydalanadi.
Admin ID sozlanmagan bo‘lsa, bot `/start` javobida Telegram ID’ni ko‘rsatadi. Shu ID’ni `.env`ga yozib, botni qayta ishga tushiring.

Har tashrifda Chromium bilan mos mobil telefon profillaridan boshqa biri ishlatiladi. Ketma-ket ikki tashrif bir xil profilni tanlamaydi.

## 6. Botni ishga tushirish
Development rejimida (fayllar o'zgarsa avtomatik qayta yuklanadi):
```bash
npm run dev
```
Yoki oddiy rejimda:
```bash
npm start
```

## 7. Botni Telegram'da sinash
1. Bot bilan chat oching, `/start` buyrug'ini yuboring
2. "🚀 Yangi test boshlash" tugmasini bosing
3. Sayt linkini kiriting (masalan `https://example.com`)
4. Tashriflar sonini kiriting (masalan `5`)
5. Davomiylikni daqiqalarda kiriting (masalan `10`)
6. "✅ Tasdiqlash" tugmasini bosing — progress xabari avtomatik yangilanadi; bot qayta ishga tushsa, oxirgi yakunlangan tashrifdan keyin davom etadi (o‘sha paytda uzilgan tashrif qayta uriniladi)
7. Kerak bo'lsa `/stop` buyrug'i bilan to'xtatish, `/status` bilan holatni ko'rish mumkin
8. Test tugaganda bot yakuniy natijani alohida xabar qilib yuboradi

## 8. Prod muhitda ishga tushirish (ixtiyoriy)
```bash
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

## Eslatma
Tizim faqat ruxsatli test muhitida QA/Load Testing maqsadida ishlatilishi kerak.
