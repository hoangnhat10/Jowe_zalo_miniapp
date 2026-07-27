import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { CheckoutSDK } from "zmp-sdk/apis";
import { BadgePercent, Home, Minus, Phone, Plus, ReceiptText, Search, ShoppingBag, Sparkles, Store, Ticket, X } from "lucide-react";
import "./styles.css";

const PRODUCT_API = "https://jowebespoke.com/wp-json/wc/store/v1/products?per_page=24";
const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.DEV ? "http://localhost:3001/api" : "https://jowe-zalo-miniapp.onrender.com/api");
const STORE_PHONE = "0944234186";

const categories = [
  { name: "Bộ sưu tập Bespoke", slug: "bespoke", image: "https://jowebespoke.com/wp-content/uploads/2025/12/511418938_693562500115220_8261241369340977106_n.jpg" },
  { name: "Cặp da", slug: "briefcase", image: "https://jowebespoke.com/wp-content/uploads/2025/09/509355784_689875060483964_7943024477172839534_n.jpg" },
  { name: "Ví cầm tay", slug: "clutch", image: "https://jowebespoke.com/wp-content/uploads/2024/11/462701602_512039858267486_6444569907512303292_n.jpg" },
  { name: "Túi nữ", slug: "women", image: "https://jowebespoke.com/wp-content/uploads/2025/12/TL_0194-scaled.jpg" },
];

const fallbackProducts = [
  {
    id: 1,
    name: "Imperium Crocodile Briefcase",
    permalink: "https://jowebespoke.com/shop/",
    prices: { price: "0", currency_minor_unit: 0 },
    images: [{ src: "https://jowebespoke.com/wp-content/uploads/2026/07/polaroid-01-400x400.jpg" }],
    short_description: "Dấu ấn độc bản cho quý ông bản lĩnh.",
  },
  {
    id: 2,
    name: "The Cipher Clutch",
    permalink: "https://jowebespoke.com/shop/",
    prices: { price: "0", currency_minor_unit: 0 },
    images: [{ src: "https://jowebespoke.com/wp-content/uploads/2026/07/polaroid-01-2-400x400.jpg" }],
    short_description: "Tinh thần của những chiếc két sắt cổ điển.",
  },
];

const navItems = [
  { key: "home", label: "Trang chủ", icon: Home },
  { key: "shop", label: "Cửa hàng", icon: Store },
  { key: "cart", label: "Giỏ hàng", icon: ShoppingBag },
  { key: "orders", label: "Đơn hàng", icon: ReceiptText },
  { key: "vouchers", label: "Voucher", icon: Ticket },
];

function stripHtml(value = "") {
  return decodeText(value.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ")).trim();
}

function decodeText(value = "") {
  if (typeof document === "undefined") return value;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = value;
  return textarea.value;
}

function productName(product) {
  return decodeText(product?.name || "");
}

function productCategories(product) {
  return product?.categories?.map((item) => decodeText(item.name)).filter(Boolean) || [];
}

function productSpecs(product) {
  const text = stripHtml(product?.description || "");
  const specs = [];
  const patterns = [
    ["Chất liệu", /(?:Material|Chất liệu)\s*:\s*([^\n–-]+)/i],
    ["Màu sắc", /(?:Color|Màu sắc)\s*:\s*([^\n–-]+)/i],
    ["Kích thước", /(?:Size|Kích thước)\s*:\s*([^\n–-]+)/i],
  ];

  patterns.forEach(([label, pattern]) => {
    const match = text.match(pattern);
    if (match?.[1]) specs.push({ label, value: match[1].trim() });
  });

  return specs;
}

function productSummary(product) {
  return stripHtml(product?.short_description) || stripHtml(product?.description) || "Sản phẩm da thủ công cao cấp của JOWE Bespoke.";
}

function priceNumber(product) {
  const raw = Number(product?.prices?.price || product?.price || 0);
  const minor = Number(product?.prices?.currency_minor_unit || 0);
  return raw ? Math.round(raw / 10 ** minor) : 0;
}

function money(value) {
  if (!value) return "Liên hệ";
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

function statusText(order) {
  if (order.paymentStatus === "paid") return "Đã xác nhận thanh toán";
  if (order.status === "pending_payment") return "Chờ thanh toán/đối soát";
  return "Đang xử lý";
}

function App() {
  const [tab, setTab] = useState("home");
  const [products, setProducts] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [cart, setCart] = useState([]);
  const [voucherCode, setVoucherCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [payment, setPayment] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let mounted = true;
    fetch(PRODUCT_API)
      .then((res) => res.json())
      .then((data) => mounted && setProducts(Array.isArray(data) && data.length ? data : fallbackProducts))
      .catch(() => mounted && setProducts(fallbackProducts))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    loadVouchers();
    loadOrders();
  }, []);

  async function loadVouchers() {
    try {
      const res = await fetch(`${API_BASE}/vouchers`);
      const data = await res.json();
      if (data.success) setVouchers(data.vouchers);
    } catch {
      setMessage("Chưa kết nối được máy chủ JOWE. Vui lòng thử lại sau.");
    }
  }

  async function loadOrders() {
    try {
      const res = await fetch(`${API_BASE}/orders`);
      const data = await res.json();
      if (data.success) setOrders(data.orders);
    } catch {
      setOrders([]);
    }
  }

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const name = productName(product).toLowerCase();
      const matchesSearch = !query || name.includes(query.toLowerCase());
      const matchesCategory = activeCategory === "all" || name.includes(activeCategory);
      return matchesSearch && matchesCategory;
    });
  }, [products, query, activeCategory]);

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + priceNumber(item) * item.qty, 0);
  const selectedVoucher = vouchers.find((item) => item.code === voucherCode);
  const discount = selectedVoucher?.type === "percent" ? Math.round((cartSubtotal * selectedVoucher.value) / 100) : 0;
  const shippingFee = cartSubtotal >= 5000000 || cartSubtotal === 0 ? 0 : 50000;
  const cartTotal = Math.max(0, cartSubtotal + shippingFee - discount);

  function addToCart(product) {
    setCart((current) => {
      const exists = current.find((item) => item.id === product.id);
      if (exists) return current.map((item) => (item.id === product.id ? { ...item, qty: item.qty + 1 } : item));
      return [...current, { ...product, qty: 1 }];
    });
    setTab("cart");
    setMessage("Đã thêm sản phẩm vào giỏ hàng.");
  }

  function updateQty(productId, step) {
    setCart((current) => current.map((item) => (item.id === productId ? { ...item, qty: Math.max(0, item.qty + step) } : item)).filter((item) => item.qty > 0));
  }

  async function checkout() {
    if (!cart.length) return setMessage("Giỏ hàng đang trống.");
    if (cartTotal <= 0) return setMessage("Các sản phẩm này đang để giá liên hệ. Vui lòng gọi JOWE để chốt giá trước khi thanh toán.");
    setMessage("Đang tạo đơn hàng...");
    try {
      const orderRes = await fetch(`${API_BASE}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucherCode,
          customer: { name: "Khách Zalo", phone: STORE_PHONE },
          items: cart.map((item) => ({ id: item.id, name: item.name, image: item.images?.[0]?.src, qty: item.qty, prices: item.prices })),
        }),
      });
      const orderData = await orderRes.json();
      if (!orderData.success) throw new Error(orderData.message);

      const payRes = await fetch(`${API_BASE}/payments/bank/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: orderData.order.id }),
      });
      const payData = await payRes.json();
      if (!payData.success) throw new Error(payData.message);

      let openedCheckout = false;
      try {
        const checkoutRes = await fetch(`${API_BASE}/payments/zalo-checkout/order`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: orderData.order.id }),
        });
        const checkoutData = await checkoutRes.json();

        if (checkoutData.success) {
          await CheckoutSDK.createOrder(checkoutData.checkoutPayload);
          openedCheckout = true;
          setMessage("Đã mở cổng thanh toán ngân hàng. Đơn hàng sẽ được xác nhận sau khi hệ thống nhận kết quả thanh toán.");
        }
      } catch {
        setMessage("Chưa mở được cổng ngân hàng trong Zalo. Vui lòng dùng QR chuyển khoản bên dưới.");
      }

      setPayment(payData);
      setCart([]);
      setVoucherCode("");
      await loadOrders();
      setTab("orders");
      if (!openedCheckout) setMessage(payData.message);
    } catch (error) {
      setMessage(error.message || "Không tạo được thanh toán. Hãy kiểm tra backend.");
    }
  }

  return (
    <main>
      <Header cartCount={cartCount} setTab={setTab} />
      {message && <button className="toast" onClick={() => setMessage("")}>{message}</button>}

      {tab === "home" && <HomeScreen setTab={setTab} setActiveCategory={setActiveCategory} />}
      {tab === "shop" && <ShopScreen loading={loading} products={filteredProducts} query={query} setQuery={setQuery} activeCategory={activeCategory} setActiveCategory={setActiveCategory} addToCart={addToCart} setSelected={setSelected} />}
      {tab === "cart" && <CartScreen cart={cart} vouchers={vouchers} voucherCode={voucherCode} setVoucherCode={setVoucherCode} updateQty={updateQty} subtotal={cartSubtotal} shippingFee={shippingFee} discount={discount} total={cartTotal} checkout={checkout} />}
      {tab === "orders" && <OrdersScreen orders={orders} loadOrders={loadOrders} payment={payment} />}
      {tab === "vouchers" && <VoucherScreen vouchers={vouchers} voucherCode={voucherCode} setVoucherCode={setVoucherCode} setTab={setTab} />}

      <Footer tab={tab} setTab={setTab} cartCount={cartCount} />
      {selected && <ProductModal product={selected} addToCart={addToCart} close={() => setSelected(null)} />}
    </main>
  );
}

function Header({ cartCount, setTab }) {
  return (
    <header className="app-header">
      <img src="https://jowebespoke.com/wp-content/uploads/2024/09/logo.svg" alt="JOWE Bespoke" />
      <button className="cart-pill dark-pill" onClick={() => setTab("cart")}><ShoppingBag size={18} /> {cartCount}</button>
    </header>
  );
}

function HomeScreen({ setTab, setActiveCategory }) {
  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <span className="eyebrow"><Sparkles size={15} /> Từ năm 1995</span>
          <h1>Đồ da bespoke cho phong cách độc bản</h1>
          <p>Trải nghiệm mua sắm JOWE trên Zalo: xem sản phẩm, nhận voucher, tạo đơn và thanh toán chuyển khoản an toàn.</p>
          <div className="hero-actions">
            <button className="primary-btn" onClick={() => setTab("shop")}>Mua sắm ngay</button>
            <a href={`tel:${STORE_PHONE}`} className="secondary-btn"><Phone size={17} /> Gọi JOWE</a>
          </div>
        </div>
      </section>

      <section className="intro-card">
        <p>"Thiết kế cho sự khác biệt"</p>
        <span>JOWE là thương hiệu độc lập, tự do sáng tạo và chế tác các sản phẩm đồ da cao cấp không thể sao chép.</span>
      </section>

      <section className="section">
        <div className="section-heading"><span>Danh mục nổi bật</span><h2>Chọn phong cách của bạn</h2></div>
        <div className="category-grid">
          {categories.map((category) => (
            <button key={category.name} onClick={() => { setActiveCategory(category.slug); setTab("shop"); }} className="category">
              <img src={category.image} alt={category.name} />
              <span>{category.name}</span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

function ShopScreen({ loading, products, query, setQuery, activeCategory, setActiveCategory, addToCart, setSelected }) {
  return (
    <section className="section page-section">
      <div className="section-heading row"><div><span>Cửa hàng</span><h2>Sản phẩm mới từ website</h2></div><button className="reset-btn" onClick={() => setActiveCategory("all")}>Tất cả</button></div>
      <label className="search-box"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm briefcase, clutch, ví da..." /></label>
      <div className="chip-row">{categories.map((item) => <button key={item.slug} className={activeCategory === item.slug ? "chip active" : "chip"} onClick={() => setActiveCategory(item.slug)}>{item.name}</button>)}</div>
      {loading ? <div className="loading">Đang tải sản phẩm JOWE...</div> : <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} addToCart={addToCart} setSelected={setSelected} />)}</div>}
    </section>
  );
}

function ProductCard({ product, addToCart, setSelected }) {
  const cats = productCategories(product);
  const specs = productSpecs(product);
  const summary = productSummary(product);

  return (
    <article className="product-card">
      <button className="image-button" onClick={() => setSelected(product)}>
        <img src={product.images?.[0]?.thumbnail || product.images?.[0]?.src || categories[0].image} alt={productName(product)} />
        <span className="image-count">{product.images?.length || 1} ảnh</span>
      </button>
      <div className="product-body">
        <div className="product-meta-row"><span>{cats[0] || "JOWE"}</span><span>{product.is_in_stock === false ? "Hết hàng" : "Còn hàng"}</span></div>
        <h3>{productName(product)}</h3>
        <p>{summary}</p>
        {specs.length > 0 && <div className="spec-chips">{specs.slice(0, 2).map((spec) => <span key={spec.label}>{spec.value}</span>)}</div>}
        <div className="product-footer"><strong>{money(priceNumber(product))}</strong><button onClick={() => addToCart(product)}>Thêm</button></div>
      </div>
    </article>
  );
}

function CartScreen({ cart, vouchers, voucherCode, setVoucherCode, updateQty, subtotal, shippingFee, discount, total, checkout }) {
  return (
    <section className="section page-section">
      <div className="section-heading"><span>Giỏ hàng</span><h2>Sản phẩm đã chọn</h2></div>
      {!cart.length ? <p className="empty-cart">Chưa có sản phẩm. Hãy thêm sản phẩm bạn muốn JOWE tư vấn.</p> : <div className="cart-list">{cart.map((item) => <div className="cart-item" key={item.id}><img src={item.images?.[0]?.src || categories[0].image} alt={item.name} /><div><strong>{item.name}</strong><span>{money(priceNumber(item))}</span></div><div className="qty-control"><button onClick={() => updateQty(item.id, -1)}><Minus size={14} /></button><b>{item.qty}</b><button onClick={() => updateQty(item.id, 1)}><Plus size={14} /></button></div></div>)}</div>}
      <div className="checkout-card"><label>Mã voucher</label><select value={voucherCode} onChange={(event) => setVoucherCode(event.target.value)}><option value="">Không dùng voucher</option>{vouchers.map((voucher) => <option value={voucher.code} key={voucher.code}>{voucher.code} - {voucher.title}</option>)}</select><Summary subtotal={subtotal} shippingFee={shippingFee} discount={discount} total={total} /><button className="primary-btn full" onClick={checkout}>Thanh toán</button><p>Thanh toán qua chuyển khoản ngân hàng. Nếu Zalo không mở được cổng ngân hàng, Mini App sẽ hiển thị VietQR để bạn chuyển khoản đúng nội dung.</p></div>
    </section>
  );
}

function Summary({ subtotal, shippingFee, discount, total }) {
  return <div className="summary"><div><span>Tạm tính</span><b>{money(subtotal)}</b></div><div><span>Phí vận chuyển</span><b>{shippingFee ? money(shippingFee) : "Miễn phí"}</b></div><div><span>Giảm giá</span><b>-{discount ? money(discount) : "0 đ"}</b></div><div className="total"><span>Tổng thanh toán</span><b>{money(total)}</b></div></div>;
}

function OrdersScreen({ orders, loadOrders, payment }) {
  return (
    <section className="section page-section">
      <div className="section-heading row"><div><span>Của tôi</span><h2>Chi tiết đơn hàng</h2></div><button className="reset-btn" onClick={loadOrders}>Tải lại</button></div>
      {payment && <PaymentCard payment={payment} />}
      {!orders.length ? <p className="empty-cart">Bạn chưa có đơn hàng nào trên Mini App.</p> : <div className="order-list">{orders.map((order) => <article className="order-card" key={order.id}><div className="order-head"><b>{order.id}</b><span>{statusText(order)}</span></div>{order.items.map((item) => <div className="order-line" key={`${order.id}-${item.id}`}><span>{item.name} x{item.qty}</span><b>{money(item.price * item.qty)}</b></div>)}<Summary subtotal={order.subtotal} shippingFee={order.shippingFee} discount={order.discount} total={order.total} /></article>)}</div>}
    </section>
  );
}

function PaymentCard({ payment }) {
  return <div className="payment-card"><div className="section-heading"><span>Thanh toán</span><h2>Quét QR chuyển khoản</h2></div><img src={payment.vietQrUrl} alt="VietQR thanh toán" /><div className="bank-info"><span>Ngân hàng: {payment.bank.bin}</span><span>Số tài khoản: {payment.bank.accountNumber}</span><span>Chủ tài khoản: {payment.bank.accountName}</span><span>Nội dung: {payment.transferContent}</span><b>Số tiền: {money(payment.amount)}</b></div><a className="primary-btn full" href={payment.vietQrUrl} target="_blank" rel="noreferrer">Mở QR chuyển khoản</a><p>{payment.message}</p></div>;
}

function VoucherScreen({ vouchers, voucherCode, setVoucherCode, setTab }) {
  return <section className="section page-section"><div className="section-heading"><span>Ưu đãi</span><h2>Voucher của tôi</h2></div><div className="voucher-list">{vouchers.map((voucher) => <button key={voucher.code} className={voucherCode === voucher.code ? "voucher active" : "voucher"} onClick={() => { setVoucherCode(voucher.code); setTab("cart"); }}><BadgePercent size={22} /><div><b>{voucher.code}</b><span>{voucher.title}</span><p>{voucher.description}</p></div></button>)}</div></section>;
}

function Footer({ tab, setTab, cartCount }) {
  return (
    <footer className="footer-shell">
      <nav className="bottom-nav">{navItems.map((item) => { const Icon = item.icon; return <button key={item.key} className={tab === item.key ? "nav-item active" : "nav-item"} onClick={() => setTab(item.key)}><Icon size={19} />{item.key === "cart" && cartCount > 0 && <i>{cartCount}</i>}<span>{item.label}</span></button>; })}</nav>
    </footer>
  );
}

function ProductModal({ product, addToCart, close }) {
  const specs = productSpecs(product);
  const cats = productCategories(product);
  const summary = productSummary(product);

  return <div className="modal" role="dialog" aria-modal="true"><div className="modal-card product-detail-modal"><button className="close-btn" onClick={close}><X size={20} /></button><img src={product.images?.[0]?.src || categories[0].image} alt={productName(product)} /><div className="modal-gallery">{product.images?.slice(1, 5).map((image) => <img key={image.id || image.src} src={image.thumbnail || image.src} alt={image.alt || productName(product)} />)}</div><div className="product-detail-head"><span>{cats.join(" / ") || "JOWE Bespoke"}</span><strong>{product.is_in_stock === false ? "Hết hàng" : "Còn hàng"}</strong></div><h2>{productName(product)}</h2><p>{summary}</p>{specs.length > 0 && <div className="detail-specs">{specs.map((spec) => <div key={spec.label}><span>{spec.label}</span><b>{spec.value}</b></div>)}</div>}<div className="bespoke-note"><b>Dịch vụ bespoke</b><span>Tư vấn cá nhân hóa chất liệu, màu sắc, kích thước và hoàn thiện theo nhu cầu.</span></div><div className="modal-actions"><button className="primary-btn" onClick={() => addToCart(product)}>Thêm vào giỏ</button><a className="secondary-btn dark" href={product.permalink} target="_blank" rel="noreferrer">Xem website</a></div></div></div>;
}

let root = document.getElementById("root");

if (!root) {
  root = document.createElement("div");
  root.id = "root";
  document.body.appendChild(root);
}

createRoot(root).render(<App />);
