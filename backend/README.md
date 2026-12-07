# Dehqon AI Backend (TypeScript + Node.js)

Dehqon AI platformasi uchun 0 dan yozilgan REST API + WebSocket backend.

## Texnologiyalar
- **Runtime:** Node.js 24+ (TypeScript)
- **Framework:** Express + Zod validatsiya + Helmet + CORS + Rate Limiter
- **Database:** Built-in `node:sqlite` (WAL rejimi, ACID tranzaksiyalar)
- **Real-time:** `ws` WebSocket (`/ws/delivery/:deliveryId`)
- **Auth:** `crypto.scrypt` parol xeshlash + JWT Access/Refresh tokenlar
- **AI / Ob-havo:** Gemini REST API (ixtiyoriy, `GEMINI_API_KEY` orqali) va Open-Meteo jonli ob-havo API

## Ishga tushirish

```bash
cd backend
cp .env.example .env
npm install
npm run seed      # Boshlang'ich demo ma'lumotlar
npm run dev       # Development server (http://localhost:8000)
```

Production build:
```bash
npm run build
npm start
```

Testlarni ishga tushirish:
```bash
npm test
```

## Asosiy API Yo'nalishlari (`/api/v1`)
- `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me`
- `GET/PATCH /users/:userId`
- `GET/POST /farms`, `GET/PATCH/DELETE /farms/:farmId`, `GET/POST/DELETE /farms/:farmId/fields`
- `GET/POST /crops`, `GET/POST /crops/plantings/farm/:farmId`, `PATCH /crops/plantings/:plantingId/harvest`
- `GET/POST /marketplace/products`, `GET /marketplace/products/my`, `PATCH/DELETE /marketplace/products/:productId`
- `POST /marketplace/orders`, `GET /marketplace/orders`, `GET /marketplace/orders/sales`, `PATCH /marketplace/orders/:orderId/status`
- `POST /payments/create`, `GET /payments/check/:transactionId`, `POST /payments/webhook/payme`, `POST /payments/webhook/click`
- `POST /logistics/estimate`, `GET/POST /logistics/requests`, `GET/POST /logistics/drivers`, `PATCH /logistics/drivers/:driverId/location`, `GET/POST /logistics/deliveries`, `PATCH /logistics/deliveries/:deliveryId/progress`
- `WS /ws/delivery/:deliveryId`
- `POST /ai/yield-prediction`, `POST /ai/disease-detection`, `GET /ai/weather-advice`, `GET /ai/market-analysis`
- `GET /analytics/me`, `GET /analytics/overview` (admin)
- `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`
