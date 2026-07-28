import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const port = process.env.PORT || process.env.API_PORT || 3001;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.resolve(__dirname, "..", "www");

const bank = {
  bin: process.env.BANK_BIN || "970436",
  accountNumber: process.env.BANK_ACCOUNT_NUMBER || "0944234186",
  accountName: process.env.BANK_ACCOUNT_NAME || "JOWE BESPOKE",
};

const zalo = {
  appId: process.env.ZALO_APP_ID || "",
  environment: process.env.ZALO_MINIAPP_ENV || "testing",
  checkoutEnabled: process.env.ZALO_CHECKOUT_ENABLED === "true",
  checkoutPrivateKey: process.env.ZALO_CHECKOUT_PRIVATE_KEY || "",
  checkoutMethod: process.env.ZALO_CHECKOUT_METHOD || (process.env.ZALO_MINIAPP_ENV === "production" ? "BANK" : "BANK_SANDBOX"),
};

const vouchers = [
  { code: "JOWE5", title: "Ưu đãi khách mới", description: "Giảm 5% cho đơn hàng đầu tiên", type: "percent", value: 5, active: true },
  { code: "BESPOKE10", title: "Bespoke Privilege", description: "Giảm 10% cho đơn bespoke cần tư vấn", type: "percent", value: 10, active: true },
  { code: "FREESHIP", title: "Miễn phí nội thành", description: "Hỗ trợ phí vận chuyển nội thành Hà Nội", type: "shipping", value: 50000, active: true },
];

const orders = [];
const paymentEvents = [];
const productCache = { data: [], updatedAt: 0 };

app.use(cors());
app.use(express.json({ limit: "1mb" }));

function toPrice(item) {
  const raw = Number(item?.price || item?.prices?.price || 0);
  const minor = Number(item?.prices?.currency_minor_unit || 0);
  return raw ? Math.round(raw / 10 ** minor) : 0;
}

function estimatePrice(product) {
  const text = `${product.name || ""} ${product.categories?.map((item) => item.name).join(" ") || ""}`.toLowerCase();
  if (text.includes("briefcase") || text.includes("cặp") || text.includes("atlas") || text.includes("imperium")) return 18500000;
  if (text.includes("clutch")) return 12800000;
  if (text.includes("wallet") || text.includes("card") || text.includes("ví")) return 4500000;
  if (text.includes("belt") || text.includes("thắt lưng")) return 5200000;
  if (text.includes("jacket") || text.includes("áo")) return 32000000;
  if (text.includes("women") || text.includes("bag")) return 16800000;
  return 9800000;
}

function withEstimatedPrice(product) {
  const hasPrice = Number(product?.prices?.price || 0) > 0;
  if (hasPrice) return product;
  const price = estimatePrice(product);
  return {
    ...product,
    estimated_price: true,
    prices: {
      ...(product.prices || {}),
      price: String(price),
      regular_price: String(price),
      sale_price: String(price),
      currency_code: "VND",
      currency_symbol: "₫",
      currency_minor_unit: 0,
      currency_suffix: " ₫",
    },
  };
}

async function fetchJoweProducts() {
  if (productCache.data.length && Date.now() - productCache.updatedAt < 10 * 60 * 1000) return productCache.data;

  const pages = [1, 2, 3, 4];
  const results = await Promise.all(
    pages.map(async (page) => {
      const response = await fetch(`https://jowebespoke.com/wp-json/wc/store/v1/products?per_page=100&page=${page}`);
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data) ? data : [];
    }),
  );
  const products = results.flat().map(withEstimatedPrice);
  productCache.data = products;
  productCache.updatedAt = Date.now();
  return products;
}

function calculateOrder(items, voucherCode) {
  const subtotal = items.reduce((sum, item) => sum + toPrice(item) * Number(item.qty || 1), 0);
  const shippingFee = subtotal >= 5000000 || subtotal === 0 ? 0 : 50000;
  const voucher = vouchers.find((item) => item.active && item.code === String(voucherCode || "").toUpperCase());
  let discount = 0;

  if (voucher?.type === "percent") discount = Math.round((subtotal * voucher.value) / 100);
  if (voucher?.type === "shipping") discount = Math.min(shippingFee, voucher.value);

  return {
    subtotal,
    shippingFee,
    discount,
    total: Math.max(0, subtotal + shippingFee - discount),
    voucher: voucher || null,
  };
}

function createVietQrUrl(order) {
  const amount = order.total || 0;
  const content = encodeURIComponent(`JOWE ${order.id}`);
  const accountName = encodeURIComponent(bank.accountName);
  return `https://img.vietqr.io/image/${bank.bin}-${bank.accountNumber}-compact2.png?amount=${amount}&addInfo=${content}&accountName=${accountName}`;
}

function createMac(params) {
  const dataMac = Object.keys(params)
    .sort()
    .map((key) => `${key}=${typeof params[key] === "object" ? JSON.stringify(params[key]) : params[key]}`)
    .join("&");

  return crypto.createHmac("sha256", zalo.checkoutPrivateKey).update(dataMac).digest("hex");
}

function createCheckoutPayload(order) {
  const item = order.items.map((item) => ({ id: String(item.id), name: item.name, amount: item.price * item.qty, quantity: item.qty }));
  const method = JSON.stringify({ id: zalo.checkoutMethod, isCustom: false });
  const extradata = JSON.stringify({ appId: zalo.appId, orderId: order.id, storeName: "JOWE Bespoke", orderGroupId: order.id });
  const payloadForMac = {
    amount: order.total,
    desc: `Thanh toán đơn hàng ${order.id}`,
    extradata,
    item,
    method,
  };

  return {
    ...payloadForMac,
    mac: createMac(payloadForMac),
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ success: true, service: "jowe-payment-api", zaloAppId: zalo.appId, environment: zalo.environment });
});

app.get("/api/vouchers", (_req, res) => {
  res.json({ success: true, vouchers });
});

app.get("/api/products", async (_req, res) => {
  try {
    const products = await fetchJoweProducts();
    res.json({ success: true, products });
  } catch (error) {
    res.status(502).json({ success: false, message: "Không tải được sản phẩm JOWE", detail: error.message });
  }
});

app.get("/api/orders", (_req, res) => {
  res.json({ success: true, orders: [...orders].reverse() });
});

app.post("/api/orders", (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  if (!items.length) return res.status(400).json({ success: false, message: "Giỏ hàng đang trống" });

  const totals = calculateOrder(items, req.body.voucherCode);
  const order = {
    id: `JOWE${Date.now()}`,
    customer: req.body.customer || {},
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      image: item.image,
      qty: Number(item.qty || 1),
      price: toPrice(item),
    })),
    ...totals,
    paymentMethod: "bank",
    paymentStatus: "pending",
    status: "pending_payment",
    createdAt: new Date().toISOString(),
  };

  orders.push(order);
  res.status(201).json({ success: true, order });
});

app.post("/api/payments/bank/order", (req, res) => {
  const order = orders.find((item) => item.id === req.body.orderId);
  if (!order) return res.status(404).json({ success: false, message: "Không tìm thấy đơn hàng" });

  res.json({
    success: true,
    orderId: order.id,
    amount: order.total,
    method: "BANK",
    paymentStatus: order.paymentStatus,
    bank,
    transferContent: `JOWE ${order.id}`,
    vietQrUrl: createVietQrUrl(order),
    message: "Đơn hàng đang chờ thanh toán/đối soát. JOWE sẽ xác nhận sau khi nhận tiền.",
  });
});

app.post("/api/payments/zalo-checkout/order", (req, res) => {
  const order = orders.find((item) => item.id === req.body.orderId);
  if (!order) return res.status(404).json({ success: false, message: "Không tìm thấy đơn hàng" });
  if (!zalo.checkoutEnabled || !zalo.checkoutPrivateKey) {
    return res.status(400).json({ success: false, message: "Zalo Checkout chưa được kích hoạt" });
  }

  res.json({
    success: true,
    orderId: order.id,
    amount: order.total,
    method: zalo.checkoutMethod,
    checkoutPayload: createCheckoutPayload(order),
  });
});

app.post("/api/payments/zalo-checkout/callback", (req, res) => {
  paymentEvents.push({
    id: `ZALO${Date.now()}`,
    provider: "zalo_checkout",
    status: "received",
    rawPayloadRedacted: req.body,
    createdAt: new Date().toISOString(),
  });

  res.json({ success: true });
});

app.post("/api/payments/zalo-checkout/notify", (req, res) => {
  paymentEvents.push({
    id: `ZALONOTIFY${Date.now()}`,
    provider: "zalo_checkout_notify",
    status: "received",
    rawPayloadRedacted: req.body,
    createdAt: new Date().toISOString(),
  });

  res.json({ success: true });
});

app.post("/api/admin/orders/:orderId/confirm-payment", (req, res) => {
  const order = orders.find((item) => item.id === req.params.orderId);
  if (!order) return res.status(404).json({ success: false, message: "Không tìm thấy đơn hàng" });
  if (order.paymentStatus === "paid") return res.json({ success: true, order });

  const event = {
    id: `PAY${Date.now()}`,
    provider: "manual_bank",
    providerTransactionId: req.body.transactionId || `MANUAL-${order.id}`,
    amount: order.total,
    status: "paid",
    createdAt: new Date().toISOString(),
  };

  paymentEvents.push(event);
  order.paymentStatus = "paid";
  order.status = "confirmed";
  order.paymentEventId = event.id;
  res.json({ success: true, order });
});

app.use(express.static(distPath));

app.get(/.*/, (_req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

app.listen(port, () => {
  console.log(`JOWE payment API running at http://localhost:${port}`);
});
