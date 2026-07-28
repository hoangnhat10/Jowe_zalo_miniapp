import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "crypto";
import path from "path";
import pg from "pg";
import { fileURLToPath } from "url";

const app = express();
const port = process.env.PORT || process.env.API_PORT || 3001;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.resolve(__dirname, "..", "www");
const pool = process.env.DATABASE_URL ? new pg.Pool({ connectionString: process.env.DATABASE_URL }) : null;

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
  checkoutMethod: process.env.ZALO_CHECKOUT_METHOD || "BANK",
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
  const cached = await getCachedProducts();
  if (cached && Date.now() - cached.updatedAt < 60 * 60 * 1000) {
    productCache.data = cached.products;
    productCache.updatedAt = cached.updatedAt;
    return cached.products;
  }

  const pages = [1, 2];
  try {
    const results = await Promise.all(
      pages.map(async (page) => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4500);
        const response = await fetch(`https://jowebespoke.com/wp-json/wc/store/v1/products?per_page=100&page=${page}`, { signal: controller.signal });
        clearTimeout(timeout);
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data) ? data : [];
      }),
    );
    const products = results.flat().map(withEstimatedPrice);
    if (products.length) {
      productCache.data = products;
      productCache.updatedAt = Date.now();
      await saveCachedProducts(products);
      return products;
    }
  } catch {
    if (cached) return cached.products;
  }

  return cached?.products || [];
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

async function initDb() {
  if (!pool) return;
  await pool.query(`
    create table if not exists orders (
      id text primary key,
      customer jsonb not null default '{}'::jsonb,
      items jsonb not null default '[]'::jsonb,
      subtotal integer not null default 0,
      shipping_fee integer not null default 0,
      discount integer not null default 0,
      total integer not null default 0,
      voucher jsonb,
      payment_method text not null default 'bank',
      payment_status text not null default 'pending',
      status text not null default 'pending_payment',
      payment_event_id text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    )
  `);
  await pool.query(`
    create table if not exists payment_events (
      id text primary key,
      order_id text references orders(id) on delete set null,
      provider text not null,
      provider_transaction_id text,
      amount integer,
      status text not null,
      raw_payload jsonb,
      created_at timestamptz not null default now()
    )
  `);
  await pool.query(`
    create table if not exists product_cache (
      cache_key text primary key,
      products jsonb not null default '[]'::jsonb,
      updated_at timestamptz not null default now()
    )
  `);
}

async function getCachedProducts() {
  if (!pool) return null;
  const result = await pool.query("select products, updated_at from product_cache where cache_key = 'jowe-products'");
  if (!result.rows[0]) return null;
  return { products: result.rows[0].products || [], updatedAt: new Date(result.rows[0].updated_at).getTime() };
}

async function saveCachedProducts(products) {
  if (!pool) return;
  await pool.query(
    `insert into product_cache (cache_key, products, updated_at)
     values ('jowe-products', $1, now())
     on conflict (cache_key) do update set products = excluded.products, updated_at = now()`,
    [JSON.stringify(products)],
  );
}

function mapOrder(row) {
  return {
    id: row.id,
    customer: row.customer || {},
    items: row.items || [],
    subtotal: row.subtotal,
    shippingFee: row.shipping_fee,
    discount: row.discount,
    total: row.total,
    voucher: row.voucher,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    status: row.status,
    paymentEventId: row.payment_event_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function listOrders() {
  if (!pool) return [...orders].reverse();
  const result = await pool.query("select * from orders order by created_at desc limit 100");
  return result.rows.map(mapOrder);
}

async function findOrder(orderId) {
  if (!pool) return orders.find((item) => item.id === orderId);
  const result = await pool.query("select * from orders where id = $1", [orderId]);
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

async function saveOrder(order) {
  if (!pool) {
    orders.push(order);
    return order;
  }

  await pool.query(
    `insert into orders (id, customer, items, subtotal, shipping_fee, discount, total, voucher, payment_method, payment_status, status, created_at, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now())`,
    [order.id, order.customer, JSON.stringify(order.items), order.subtotal, order.shippingFee, order.discount, order.total, order.voucher, order.paymentMethod, order.paymentStatus, order.status, order.createdAt],
  );
  return order;
}

async function savePaymentEvent(event) {
  if (!pool) {
    paymentEvents.push(event);
    return event;
  }

  await pool.query(
    `insert into payment_events (id, order_id, provider, provider_transaction_id, amount, status, raw_payload, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [event.id, event.orderId || null, event.provider, event.providerTransactionId || null, event.amount || null, event.status, event.rawPayloadRedacted || event.rawPayload || null, event.createdAt],
  );
  return event;
}

async function confirmOrderPayment(orderId, event) {
  if (!pool) {
    const order = orders.find((item) => item.id === orderId);
    if (!order) return null;
    order.paymentStatus = "paid";
    order.status = "confirmed";
    order.paymentEventId = event.id;
    return order;
  }

  const result = await pool.query(
    `update orders
     set payment_status = 'paid', status = 'confirmed', payment_event_id = $2, updated_at = now()
     where id = $1
     returning *`,
    [orderId, event.id],
  );
  return result.rows[0] ? mapOrder(result.rows[0]) : null;
}

function createCheckoutPayload(order, checkoutMethod = zalo.checkoutMethod) {
  const item = order.items.map((item) => ({ id: String(item.id), name: item.name, amount: item.price * item.qty, quantity: item.qty }));
  const method = JSON.stringify({ id: checkoutMethod, isCustom: false });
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
  res.json({ success: true, service: "jowe-payment-api", zaloAppId: zalo.appId, environment: zalo.environment, database: pool ? "postgres" : "memory" });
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

app.get("/api/orders", async (_req, res) => {
  try {
    res.json({ success: true, orders: await listOrders() });
  } catch (error) {
    res.status(500).json({ success: false, message: "Không tải được đơn hàng", detail: error.message });
  }
});

app.post("/api/orders", async (req, res) => {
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

  try {
    await saveOrder(order);
    res.status(201).json({ success: true, order });
  } catch (error) {
    res.status(500).json({ success: false, message: "Không lưu được đơn hàng", detail: error.message });
  }
});

app.post("/api/payments/bank/order", async (req, res) => {
  const order = await findOrder(req.body.orderId);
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

app.post("/api/payments/zalo-checkout/order", async (req, res) => {
  const order = await findOrder(req.body.orderId);
  if (!order) return res.status(404).json({ success: false, message: "Không tìm thấy đơn hàng" });
  if (!zalo.checkoutEnabled || !zalo.checkoutPrivateKey) {
    return res.status(400).json({ success: false, message: "Zalo Checkout chưa được kích hoạt" });
  }

  const checkoutMethod = req.body.method || zalo.checkoutMethod;

  res.json({
    success: true,
    orderId: order.id,
    amount: order.total,
    method: checkoutMethod,
    checkoutPayload: createCheckoutPayload(order, checkoutMethod),
  });
});

app.post("/api/payments/zalo-checkout/callback", async (req, res) => {
  await savePaymentEvent({
    id: `ZALO${Date.now()}`,
    orderId: req.body?.orderId || req.body?.extradata?.orderId,
    provider: "zalo_checkout",
    status: "received",
    rawPayloadRedacted: req.body,
    createdAt: new Date().toISOString(),
  });

  res.json({ success: true });
});

app.post("/api/payments/zalo-checkout/notify", async (req, res) => {
  await savePaymentEvent({
    id: `ZALONOTIFY${Date.now()}`,
    orderId: req.body?.orderId || req.body?.extradata?.orderId,
    provider: "zalo_checkout_notify",
    status: "received",
    rawPayloadRedacted: req.body,
    createdAt: new Date().toISOString(),
  });

  res.json({ success: true });
});

app.post("/api/admin/orders/:orderId/confirm-payment", async (req, res) => {
  const existing = await findOrder(req.params.orderId);
  if (!existing) return res.status(404).json({ success: false, message: "Không tìm thấy đơn hàng" });
  if (existing.paymentStatus === "paid") return res.json({ success: true, order: existing });

  const event = {
    id: `PAY${Date.now()}`,
    orderId: existing.id,
    provider: "manual_bank",
    providerTransactionId: req.body.transactionId || `MANUAL-${existing.id}`,
    amount: existing.total,
    status: "paid",
    createdAt: new Date().toISOString(),
  };

  await savePaymentEvent(event);
  const order = await confirmOrderPayment(existing.id, event);
  if (!order) return res.status(404).json({ success: false, message: "Không tìm thấy đơn hàng" });
  res.json({ success: true, order });
});

app.use(express.static(distPath));

app.get(/.*/, (_req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

initDb()
  .then(() => {
    app.listen(port, () => {
      console.log(`JOWE payment API running at http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Cannot initialize database", error);
    process.exit(1);
  });
