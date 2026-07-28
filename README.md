# JOWE Zalo Mini App

Mini App bán hàng JOWE Bespoke, gồm frontend React/Vite và backend Express cho đơn hàng, voucher, thanh toán chuyển khoản/VietQR.

## Chạy local

```bash
npm install
npm run dev:api
npm run dev
```

Frontend: `http://localhost:3000`

Backend: `http://localhost:3001/api/health`

## Deploy Render

Backend serve frontend đã build từ thư mục `www`.

Build command:

```bash
npm install && npm run build
```

Start command:

```bash
npm start
```

## Biến môi trường ngân hàng

```env
PORT=3001
BANK_BIN=970436
BANK_ACCOUNT_NUMBER=0944234186
BANK_ACCOUNT_NAME=JOWE BESPOKE
ZALO_APP_ID=3092736545780267059
ZALO_MINIAPP_ENV=testing
ZALO_CHECKOUT_ENABLED=true
ZALO_CHECKOUT_METHOD=BANK
ZALO_CHECKOUT_PRIVATE_KEY=<private-key-tren-zalo-dashboard>
DATABASE_URL=<neon-postgres-connection-string>
ADMIN_TOKEN=<token-bao-mat-api-admin>
```
