import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { CheckoutSDK, getUserInfo } from "zmp-sdk/apis";
import { BadgePercent, ChevronLeft, ChevronRight, Gift, Globe2, Home, MapPin, Minus, Phone, Plus, ReceiptText, Search, ShoppingBag, Sparkles, Store, X } from "lucide-react";
import "./styles.css";

const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.DEV ? "http://localhost:3001/api" : "https://jowe-zalo-miniapp.onrender.com/api");
const PRODUCT_API = `${API_BASE}/products`;
const STORE_PHONE = "0944234186";
const STORE_ADDRESS = "181 Kim Mã, Ba Đình, Hà Nội";
const STORE_WEBSITE = "https://jowebespoke.com";

const categories = [
  { name: "Bộ sưu tập Bespoke", slug: "bespoke", image: "https://jowebespoke.com/wp-content/uploads/2025/12/511418938_693562500115220_8261241369340977106_n.jpg" },
  { name: "Cặp da", slug: "briefcase", image: "https://jowebespoke.com/wp-content/uploads/2025/09/509355784_689875060483964_7943024477172839534_n.jpg" },
  { name: "Ví cầm tay", slug: "clutch", image: "https://jowebespoke.com/wp-content/uploads/2024/11/462701602_512039858267486_6444569907512303292_n.jpg" },
  { name: "Túi nữ", slug: "women", image: "https://jowebespoke.com/wp-content/uploads/2025/12/TL_0194-scaled.jpg" },
];

const navItems = [
  { key: "home", label: "Trang chủ", icon: Home },
  { key: "shop", label: "Cửa hàng", icon: Store },
  { key: "cart", label: "Giỏ hàng", icon: ShoppingBag },
  { key: "orders", label: "Của tôi", icon: OkPersonIcon },
];

const rewardVouchers = [
  { code: "JOWE-50K", title: "Voucher 50.000đ", points: 50, description: "Áp dụng cho phụ kiện da và dịch vụ chăm sóc sản phẩm." },
  { code: "JOWE-150K", title: "Voucher 150.000đ", points: 120, description: "Dành cho đơn hàng từ 3.000.000đ." },
  { code: "BESPOKE-500K", title: "Voucher Bespoke 500.000đ", points: 320, description: "Áp dụng cho đơn bespoke hoặc đặt may theo yêu cầu." },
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

function priceLabel(product) {
  const price = priceNumber(product);
  if (!price) return "Liên hệ";
  return product?.estimated_price ? `Từ ${money(price)}` : money(price);
}

function money(value) {
  if (!value) return "Liên hệ";
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

function inviteCodeFrom(value = "Khach JOWE") {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  return `JOWE-${hash.toString(36).toUpperCase().padStart(8, "0").slice(-8)}`;
}

function getLocalCustomerId() {
  const key = "jowe-customer-id";
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const generated = `LOCAL-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  localStorage.setItem(key, generated);
  return generated;
}

function statusText(order) {
  if (order.paymentStatus === "paid") return "Đã xác nhận thanh toán";
  if (order.status === "pending_payment") return "Chờ thanh toán/đối soát";
  return "Đang xử lý";
}

function OkPersonIcon({ size = 19 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M7 8h27a7 7 0 0 1 7 7v12a7 7 0 0 1-7 7H21L8 43l4-9H7a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7Z" fill="#fff8ea" stroke="currentColor" strokeWidth="4" />
      <path d="M10 22h4v4h-4v-4Zm8 0h4v4h-4v-4Zm8 0h4v4h-4v-4Z" fill="currentColor" />
      <circle cx="38" cy="23" r="8" fill="#ffd7bd" stroke="currentColor" strokeWidth="4" />
      <path d="M47 16 55 5c2-3 7-1 6 3l-5 22c-1 4-5 7-9 7h-2v20c0 3-2 5-5 5s-5-2-5-5V42h-5v15c0 3-2 5-5 5s-5-2-5-5V36c0-8 6-14 14-14" fill="#ffd06b" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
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
  const [customerName, setCustomerName] = useState("Khách JOWE");
  const [customerId, setCustomerId] = useState(() => getLocalCustomerId());

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetch(PRODUCT_API)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data?.products) ? data.products : data;
        if (mounted) setProducts(Array.isArray(list) ? list : []);
      })
      .catch(() => mounted && setProducts([]))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    loadVouchers();
    loadOrders();
  }, []);

  useEffect(() => {
    let mounted = true;
    getUserInfo()
      .then(({ userInfo }) => {
        if (mounted && userInfo?.name) setCustomerName(userInfo.name);
        if (mounted && userInfo?.id) setCustomerId(userInfo.id);
      })
      .catch(() => {
        if (mounted) setCustomerName("Khách JOWE");
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(""), 2600);
    return () => window.clearTimeout(timer);
  }, [message]);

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
      if (data.success) setOrders(data.orders || []);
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
    setMessage("Đã thêm sản phẩm vào giỏ hàng.");
  }

  function buyNow(product) {
    addToCart(product);
    setTab("cart");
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
          customer: { name: customerName, phone: STORE_PHONE },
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

      setPayment(payData);
      setCart([]);
      setVoucherCode("");
      setTab("orders");
      loadOrders();

      async function openZaloCheckout(method) {
        const checkoutRes = await fetch(`${API_BASE}/payments/zalo-checkout/order`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: orderData.order.id, method }),
        });
        const checkoutData = await checkoutRes.json();
        if (!checkoutData.success) throw new Error(checkoutData.message);
        await CheckoutSDK.createOrder(checkoutData.checkoutPayload);
        return checkoutData;
      }

      try {
        await openZaloCheckout("BANK");
        setMessage("Đã mở cổng thanh toán ngân hàng.");
      } catch (error) {
        try {
          await openZaloCheckout("BANK_SANDBOX");
          setMessage("Đã mở cổng thanh toán thử nghiệm.");
        } catch {
          setMessage("Cổng ngân hàng chưa kích hoạt. QR đã sẵn sàng trong Đơn hàng.");
        }
      }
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
      {tab === "orders" && <OrdersScreen orders={orders} loadOrders={loadOrders} payment={payment} customerName={customerName} customerId={customerId} />}

      <Footer tab={tab} setTab={setTab} cartCount={cartCount} />
      {selected && <ProductModal product={selected} addToCart={addToCart} buyNow={buyNow} close={() => setSelected(null)} />}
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

      <section className="home-highlights">
        <div><b>30+</b><span>Năm thủ công da</span></div>
        <div><b>1:1</b><span>Tư vấn bespoke</span></div>
        <div><b>2</b><span>Showroom Hà Nội</span></div>
      </section>

      <section className="section story-section">
        <div className="story-card">
          <img src="https://jowebespoke.com/wp-content/uploads/2024/11/close-up-engraving-art-tools-1-scaled.jpg" alt="Nghệ nhân JOWE" />
          <div>
            <span>Nghệ thuật chế tác</span>
            <h2>Mỗi cá nhân, một thiết kế</h2>
            <p>Chọn chất liệu, màu sắc, kích thước và chi tiết hoàn thiện để tạo nên sản phẩm mang dấu ấn riêng.</p>
          </div>
        </div>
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

      <section className="section showroom-section">
        <div>
          <span>The Art of Living</span>
          <h2>Ghé JOWE để cảm nhận da thật</h2>
          <p>{STORE_ADDRESS}. Hotline tư vấn: {STORE_PHONE}</p>
          <button className="primary-btn" onClick={() => setTab("shop")}>Khám phá bộ sưu tập</button>
        </div>
      </section>
    </>
  );
}

function ShopScreen({ loading, products, query, setQuery, activeCategory, setActiveCategory, addToCart, setSelected }) {
  return (
    <section className="section page-section">
      <div className="section-heading"><span>Cửa hàng</span><h2>Sản phẩm mới từ JOWE Bespoke</h2></div>
      <label className="search-box"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm briefcase, clutch, ví da..." /></label>
      <div className="chip-row"><button className={activeCategory === "all" ? "chip active" : "chip"} onClick={() => setActiveCategory("all")}>Tất cả</button>{categories.map((item) => <button key={item.slug} className={activeCategory === item.slug ? "chip active" : "chip"} onClick={() => setActiveCategory(item.slug)}>{item.name}</button>)}</div>
      {loading && <div className="loading compact-loading">Đang cập nhật sản phẩm mới...</div>}
      {!loading && !products.length && <p className="empty-cart">Chưa tải được sản phẩm. Vui lòng thử lại sau hoặc gọi JOWE để được tư vấn.</p>}
      <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} addToCart={addToCart} setSelected={setSelected} />)}</div>
    </section>
  );
}

function ProductCard({ product, addToCart, setSelected }) {
  const cats = productCategories(product);
  const specs = productSpecs(product);
  const summary = productSummary(product);
  const openProduct = () => setSelected(product);

  return (
    <article className="product-card" role="button" tabIndex={0} onClick={openProduct} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") openProduct(); }}>
      <button className="image-button" onClick={openProduct} aria-label={`Xem ${productName(product)}`}>
        <img src={product.images?.[0]?.thumbnail || product.images?.[0]?.src || categories[0].image} alt={productName(product)} />
        <span className="image-count">{product.images?.length || 1} ảnh</span>
      </button>
      <div className="product-body">
        <div className="product-meta-row"><span>{cats[0] || "JOWE"}</span><span>{product.is_in_stock === false ? "Hết hàng" : "Còn hàng"}</span></div>
        <h3>{productName(product)}</h3>
        <p>{summary}</p>
        {specs.length > 0 && <div className="spec-chips">{specs.slice(0, 2).map((spec) => <span key={spec.label}>{spec.value}</span>)}</div>}
        <div className="product-footer"><strong>{priceLabel(product)}</strong><button onClick={(event) => { event.stopPropagation(); addToCart(product); }}>Thêm</button></div>
      </div>
    </article>
  );
}

function CartScreen({ cart, vouchers, voucherCode, setVoucherCode, updateQty, subtotal, shippingFee, discount, total, checkout }) {
  return (
    <section className="section page-section">
      <div className="section-heading"><span>Giỏ hàng</span><h2>Sản phẩm đã chọn</h2></div>
      {!cart.length ? <p className="empty-cart">Chưa có sản phẩm. Hãy thêm sản phẩm bạn muốn JOWE tư vấn.</p> : <div className="cart-list">{cart.map((item) => <div className="cart-item" key={item.id}><img src={item.images?.[0]?.src || categories[0].image} alt={productName(item)} /><div className="cart-item-info"><strong>{productName(item)}</strong><span>{money(priceNumber(item))}</span></div><div className="qty-control"><button onClick={() => updateQty(item.id, -1)} aria-label="Giảm số lượng"><Minus size={15} /></button><b>{item.qty}</b><button onClick={() => updateQty(item.id, 1)} aria-label="Tăng số lượng"><Plus size={15} /></button></div></div>)}</div>}
      <div className="checkout-card"><label>Mã voucher</label><select value={voucherCode} onChange={(event) => setVoucherCode(event.target.value)}><option value="">Không dùng voucher</option>{vouchers.map((voucher) => <option value={voucher.code} key={voucher.code}>{voucher.code} - {voucher.title}</option>)}</select><Summary subtotal={subtotal} shippingFee={shippingFee} discount={discount} total={total} /><button className="primary-btn full" onClick={checkout}>Thanh toán</button><p>Thanh toán qua chuyển khoản ngân hàng. Nếu Zalo không mở được cổng ngân hàng, Mini App sẽ hiển thị VietQR để bạn chuyển khoản đúng nội dung.</p></div>
    </section>
  );
}

function Summary({ subtotal, shippingFee, discount, total }) {
  return <div className="summary"><div><span>Tạm tính</span><b>{money(subtotal)}</b></div><div><span>Phí vận chuyển</span><b>{shippingFee ? money(shippingFee) : "Miễn phí"}</b></div><div><span>Giảm giá</span><b>-{discount ? money(discount) : "0 đ"}</b></div><div className="total"><span>Tổng thanh toán</span><b>{money(total)}</b></div></div>;
}

function OrdersScreen({ orders, loadOrders, payment, customerName, customerId }) {
  const [profile, setProfile] = useState({ inviteCode: inviteCodeFrom(customerId || customerName), referralPoints: 0 });
  const [referralCode, setReferralCode] = useState("");
  const [referralMessage, setReferralMessage] = useState("");
  const inviteCode = profile.inviteCode || inviteCodeFrom(customerId || customerName);
  const points = orders.reduce((sum, order) => sum + Math.floor((order.total || 0) / 100000), 0) + Number(profile.referralPoints || 0);
  const [rewardMessage, setRewardMessage] = useState("");
  const [accountModal, setAccountModal] = useState(null);
  const [modalTouchStart, setModalTouchStart] = useState(null);

  useEffect(() => {
    let mounted = true;
    fetch(`${API_BASE}/customer/profile`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerId, name: customerName }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (mounted && data.success) setProfile(data.profile);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [customerId, customerName]);

  function redeemVoucher(reward) {
    if (points < reward.points) {
      setRewardMessage(`Bạn cần thêm ${reward.points - points} điểm để đổi ${reward.title}.`);
      return;
    }

    setRewardMessage(`Đã ghi nhận yêu cầu đổi ${reward.title}. JOWE sẽ xác nhận voucher ${reward.code}.`);
  }

  function handleAccountModalTouchEnd(event) {
    if (modalTouchStart === null) return;
    const delta = event.changedTouches[0].clientX - modalTouchStart;
    if (delta > 86) setAccountModal(null);
    setModalTouchStart(null);
  }

  function applyReferralCode() {
    const code = referralCode.trim().toUpperCase();
    if (!/^JOWE-[A-Z0-9]{6,8}$/.test(code)) {
      setReferralMessage("Mã mời chưa đúng định dạng. Ví dụ: JOWE-ABC12345.");
      return;
    }
    fetch(`${API_BASE}/customer/referral`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerId, name: customerName, referralCode: code }),
    })
      .then((res) => res.json())
      .then((data) => {
        setReferralMessage(data.message || "Đã xử lý mã mời.");
        if (data.profile) setProfile(data.profile);
      })
      .catch(() => setReferralMessage("Chưa kết nối được hệ thống mã mời. Vui lòng thử lại."));
  }

  return (
    <section className="section page-section">
      <div className="section-heading"><span>Của tôi</span><h2>Tài khoản JOWE</h2></div>
      <div className="account-hero">
        <div><b>{customerName}</b><span>Hạng thành viên: Bespoke Member</span></div>
        <strong>{points} điểm</strong>
      </div>
      <div className="account-grid">
        <button onClick={() => { loadOrders(); setAccountModal("orders"); }}><ReceiptText size={20} /><b>Đơn hàng</b><span>{orders.length} đơn đã tạo</span></button>
        <button onClick={() => setAccountModal("invite")}><Gift size={20} /><b>Mã mời</b><span>JOWE-FRIEND</span></button>
        <button onClick={() => setAccountModal("rewards")}><BadgePercent size={20} /><b>Tích điểm</b><span>{points} điểm khả dụng</span></button>
        <button onClick={() => { loadOrders(); setAccountModal("orders"); }}><ReceiptText size={20} /><b>Lịch sử</b><span>Đơn gần đây</span></button>
      </div>
      <button className="account-contact-card" onClick={() => setAccountModal("contact")}><MapPin size={20} /><div><b>Liên hệ & địa chỉ</b><span>Showroom, hotline, website JOWE</span></div></button>
      {accountModal && <div className="modal account-modal" role="dialog" aria-modal="true" onClick={() => setAccountModal(null)} onTouchStart={(event) => setModalTouchStart(event.touches[0].clientX)} onTouchEnd={handleAccountModalTouchEnd}><div className="modal-card" onClick={(event) => event.stopPropagation()}><button className="close-btn" onClick={() => setAccountModal(null)}><X size={20} /></button>{accountModal === "rewards" ? <RewardPanel points={points} rewardMessage={rewardMessage} setRewardMessage={setRewardMessage} redeemVoucher={redeemVoucher} /> : accountModal === "contact" ? <ContactPanel /> : accountModal === "invite" ? <InvitePanel inviteCode={inviteCode} referralCode={referralCode} setReferralCode={setReferralCode} referralMessage={referralMessage} applyReferralCode={applyReferralCode} /> : <OrderHistory orders={orders} payment={payment} />}</div></div>}
    </section>
  );
}

function InvitePanel({ inviteCode, referralCode, setReferralCode, referralMessage, applyReferralCode }) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopied(true);
    } catch {
      setCopied(true);
    }
  }

  return <section className="invite-panel"><div className="section-heading compact"><span>Giới thiệu bạn bè</span><h2>Mã mời JOWE</h2></div><div className="invite-code"><span>Mã của bạn</span><strong>{inviteCode}</strong></div><p>Gửi mã này cho bạn bè khi đặt hàng. Mỗi tài khoản chỉ được nhập một mã mời và nhận 30 điểm một lần.</p><button className="primary-btn full" onClick={copyCode}>{copied ? "Đã sao chép mã" : "Sao chép mã của tôi"}</button><div className="referral-form"><label>Nhập mã mời của bạn bè</label><div><input value={referralCode} onChange={(event) => setReferralCode(event.target.value.toUpperCase())} placeholder="JOWE-ABC12345" /><button onClick={applyReferralCode}>Nhận điểm</button></div>{referralMessage && <span>{referralMessage}</span>}</div></section>;
}

function ContactPanel() {
  return <section className="contact-panel"><div className="section-heading compact"><span>JOWE Bespoke</span><h2>Thông tin liên hệ</h2></div><div className="contact-list"><a href={`https://maps.google.com/?q=${encodeURIComponent(STORE_ADDRESS)}`} target="_blank" rel="noreferrer"><MapPin size={20} /><span>Showroom</span><b>{STORE_ADDRESS}</b></a><a href={`tel:${STORE_PHONE}`}><Phone size={20} /><span>Hotline</span><b>{STORE_PHONE}</b></a><a href={STORE_WEBSITE} target="_blank" rel="noreferrer"><Globe2 size={20} /><span>Website</span><b>jowebespoke.com</b></a></div><p>JOWE tư vấn sản phẩm da bespoke, đặt làm riêng và chăm sóc sản phẩm theo lịch hẹn.</p></section>;
}

function RewardPanel({ points, rewardMessage, setRewardMessage, redeemVoucher }) {
  return <section className="reward-panel compact-panel"><div className="reward-head"><div><span>Đổi thưởng</span><h2>Đổi điểm lấy voucher</h2></div><strong>{points} điểm</strong></div><div className="reward-progress"><i style={{ width: `${Math.min(100, (points / 320) * 100)}%` }} /></div><p>Mỗi 100.000đ trong đơn hàng đã xác nhận tương đương 1 điểm. Điểm chỉ dùng để đổi voucher sau khi JOWE xác nhận thanh toán.</p>{rewardMessage && <button className="reward-message" onClick={() => setRewardMessage("")}>{rewardMessage}</button>}<div className="reward-list">{rewardVouchers.map((reward) => <article key={reward.code} className={points >= reward.points ? "reward-card available" : "reward-card"}><div><b>{reward.title}</b><span>{reward.code}</span><p>{reward.description}</p></div><div className="reward-side"><strong>{reward.points} điểm</strong><button onClick={() => redeemVoucher(reward)}>{points >= reward.points ? "Đổi ngay" : "Chưa đủ"}</button></div></article>)}</div></section>;
}

function OrderHistory({ orders, payment }) {
  return <section className="order-history-panel"><div className="section-heading compact"><span>Đơn gần đây</span><h2>Lịch sử mua hàng</h2></div>{!orders.length ? <div className="soft-empty"><ReceiptText size={22} /><span>Chưa có đơn hàng. Chọn sản phẩm yêu thích để bắt đầu.</span></div> : <div className="order-list">{orders.map((order) => <article className="order-card" key={order.id}><div className="order-head"><b>{order.id}</b><span>{statusText(order)}</span></div>{order.items.map((item) => <div className="order-line" key={`${order.id}-${item.id}`}><img src={item.image || categories[0].image} alt={productName(item)} /><span>{productName(item)} x{item.qty}</span><b>{money(item.price * item.qty)}</b></div>)}<Summary subtotal={order.subtotal} shippingFee={order.shippingFee} discount={order.discount} total={order.total} />{payment?.orderId === order.id && order.paymentStatus !== "paid" && <PaymentCard payment={payment} />}</article>)}</div>}</section>;
}

function PaymentCard({ payment }) {
  const [showQr, setShowQr] = useState(false);

  return <div className="payment-card compact-payment"><button className="payment-toggle" onClick={() => setShowQr((current) => !current)}><ReceiptText size={18} /><div><b>Thanh toán chuyển khoản</b><span>{money(payment.amount)} - {payment.transferContent}</span></div><strong>{showQr ? "Ẩn QR" : "Mở QR"}</strong></button>{showQr && <div className="payment-qr-panel"><img src={payment.vietQrUrl} alt="VietQR thanh toán" /><div className="bank-info"><span>Ngân hàng: {payment.bank.bin}</span><span>Số tài khoản: {payment.bank.accountNumber}</span><span>Chủ tài khoản: {payment.bank.accountName}</span><span>Nội dung: {payment.transferContent}</span><b>Số tiền: {money(payment.amount)}</b></div><a className="primary-btn full" href={payment.vietQrUrl} target="_blank" rel="noreferrer">Mở ảnh QR</a></div>}</div>;
}

function VoucherScreen({ vouchers, voucherCode, setVoucherCode, setTab }) {
  return <section className="section page-section"><div className="section-heading"><span>Ưu đãi</span><h2>Voucher của tôi</h2></div><div className="voucher-list">{vouchers.map((voucher) => <button key={voucher.code} className={voucherCode === voucher.code ? "voucher active" : "voucher"} onClick={() => { setVoucherCode(voucher.code); setTab("cart"); }}><BadgePercent size={22} /><div><b>{voucher.code}</b><span>{voucher.title}</span><p>{voucher.description}</p></div></button>)}</div></section>;
}

function Footer({ tab, setTab, cartCount }) {
  return (
    <footer className="footer-shell">
      <nav className="bottom-nav">{navItems.map((item) => { const Icon = item.icon; return <button key={item.key} className={tab === item.key ? "nav-item active" : "nav-item"} onClick={() => setTab(item.key)}><Icon size={item.key === "orders" ? 25 : 19} />{item.key === "cart" && cartCount > 0 && <i>{cartCount}</i>}<span>{item.label}</span></button>; })}</nav>
    </footer>
  );
}

function ProductModal({ product, addToCart, buyNow, close }) {
  const images = product.images?.length ? product.images : [{ src: categories[0].image, thumbnail: categories[0].image }];
  const [activeIndex, setActiveIndex] = useState(0);
  const [previewIndex, setPreviewIndex] = useState(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [touchStart, setTouchStart] = useState(null);
  const specs = productSpecs(product);
  const cats = productCategories(product);
  const summary = productSummary(product);

  function showImage(index) {
    setImageLoaded(false);
    setActiveIndex((index + images.length) % images.length);
  }

  useEffect(() => {
    setImageLoaded(false);
    [activeIndex, activeIndex + 1, activeIndex - 1].forEach((index) => {
      const image = images[(index + images.length) % images.length];
      if (!image?.src) return;
      const preload = new Image();
      preload.src = image.src;
    });
  }, [activeIndex, images]);

  function handleTouchEnd(event) {
    if (touchStart === null) return;
    const delta = event.changedTouches[0].clientX - touchStart;
    if (Math.abs(delta) > 42) showImage(activeIndex + (delta < 0 ? 1 : -1));
    setTouchStart(null);
  }

  function handleModalTouchEnd(event) {
    if (touchStart === null) return;
    const delta = event.changedTouches[0].clientX - touchStart;
    if (delta > 86) close();
    setTouchStart(null);
  }

  return <div className="modal" role="dialog" aria-modal="true" onClick={close} onTouchStart={(event) => setTouchStart(event.touches[0].clientX)} onTouchEnd={handleModalTouchEnd}><div className="modal-card product-detail-modal" onClick={(event) => event.stopPropagation()}><button className="close-btn" onClick={close}><X size={20} /></button><div className="detail-image-stage" onTouchStart={(event) => setTouchStart(event.touches[0].clientX)} onTouchEnd={handleTouchEnd}>{!imageLoaded && <span className="image-loading">Đang tải ảnh...</span>}<button className="detail-image-button" onClick={() => setPreviewIndex(activeIndex)}><img className={imageLoaded ? "loaded" : "loading"} src={images[activeIndex]?.src || images[activeIndex]?.thumbnail || categories[0].image} alt={productName(product)} onLoad={() => setImageLoaded(true)} /></button><button className="gallery-arrow left" onClick={() => showImage(activeIndex - 1)}><ChevronLeft size={18} /></button><button className="gallery-arrow right" onClick={() => showImage(activeIndex + 1)}><ChevronRight size={18} /></button><span>{activeIndex + 1}/{images.length}</span></div><div className="modal-gallery">{images.map((image, index) => <button key={image.id || image.src} className={index === activeIndex ? "active" : ""} onClick={() => showImage(index)}><img src={image.thumbnail || image.src} alt={image.alt || productName(product)} /></button>)}</div><div className="product-detail-head"><span>{cats.join(" / ") || "JOWE Bespoke"}</span><strong>{product.is_in_stock === false ? "Hết hàng" : "Còn hàng"}</strong></div><h2>{productName(product)}</h2><p>{summary}</p>{specs.length > 0 && <div className="detail-specs">{specs.map((spec) => <div key={spec.label}><span>{spec.label}</span><b>{spec.value}</b></div>)}</div>}<div className="bespoke-note"><b>Dịch vụ bespoke</b><span>Tư vấn cá nhân hóa chất liệu, màu sắc, kích thước và hoàn thiện theo nhu cầu.</span></div><div className="modal-actions sticky-actions"><button className="primary-btn" onClick={() => { addToCart(product); close(); }}>Thêm vào giỏ</button><button className="pay-btn" onClick={() => { buyNow(product); close(); }}>Thanh toán</button></div></div>{previewIndex !== null && <ImagePreview images={images} index={previewIndex} setIndex={setPreviewIndex} title={productName(product)} />}</div>;
}

function ImagePreview({ images, index, setIndex, title }) {
  const [scale, setScale] = useState(1);
  const [touchInfo, setTouchInfo] = useState(null);

  function distance(touches) {
    return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  }

  function changeImage(nextIndex) {
    setScale(1);
    setIndex((nextIndex + images.length) % images.length);
  }

  function handleTouchStart(event) {
    if (event.touches.length === 2) {
      setTouchInfo({ mode: "pinch", distance: distance(event.touches), scale });
      return;
    }
    setTouchInfo({ mode: "swipe", x: event.touches[0].clientX });
  }

  function handleTouchMove(event) {
    if (touchInfo?.mode !== "pinch" || event.touches.length !== 2) return;
    event.preventDefault();
    const nextScale = Math.min(3, Math.max(1, touchInfo.scale * (distance(event.touches) / touchInfo.distance)));
    setScale(nextScale);
  }

  function handleTouchEnd(event) {
    if (touchInfo?.mode === "swipe" && event.changedTouches.length) {
      const delta = event.changedTouches[0].clientX - touchInfo.x;
      if (Math.abs(delta) > 46 && scale === 1) changeImage(index + (delta < 0 ? 1 : -1));
    }
    setTouchInfo(null);
  }

  return <div className="image-preview" onClick={(event) => { event.stopPropagation(); setIndex(null); }} onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd}><button className="close-btn preview-close" onClick={() => setIndex(null)}><X size={20} /></button><button className="preview-arrow left" onClick={(event) => { event.stopPropagation(); changeImage(index - 1); }}><ChevronLeft size={22} /></button><img src={images[index]?.src || categories[0].image} alt={title} style={{ transform: `scale(${scale})` }} onClick={(event) => event.stopPropagation()} /><button className="preview-arrow right" onClick={(event) => { event.stopPropagation(); changeImage(index + 1); }}><ChevronRight size={22} /></button><span>{index + 1}/{images.length} - {scale.toFixed(1)}x</span></div>;
}

let root = document.getElementById("root");

if (!root) {
  root = document.createElement("div");
  root.id = "root";
  document.body.appendChild(root);
}

createRoot(root).render(<App />);
