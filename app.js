/* global QRCode */

const STORAGE_KEYS = {
  menu: "restaurant.menu.v1",
  cart: "restaurant.cart.v1",
  sales: "restaurant.sales.v1",
  settings: "restaurant.settings.v1",
};

const rupees = (n) => `₹${Number(n || 0).toFixed(2)}`;
const nowIso = () => new Date().toISOString();
const monthKey = (iso) => {
  const d = new Date(iso);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
};
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function safeParse(json, fallback) {
  try {
    const v = JSON.parse(json);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function load(key, fallback) {
  return safeParse(localStorage.getItem(key), fallback);
}
function save(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function svgDataUri(label, accent = "#6ee7ff") {
  const safe = String(label || "").slice(0, 18);
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${accent}" stop-opacity="0.35"/>
        <stop offset="1" stop-color="#2dd4bf" stop-opacity="0.22"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="240" height="240" rx="28" fill="url(#g)"/>
    <rect x="18" y="18" width="204" height="204" rx="24" fill="rgba(0,0,0,0.18)"/>
    <text x="120" y="130" text-anchor="middle" font-family="Segoe UI, Arial" font-size="28" fill="white" font-weight="700">${escapeXml(
      safe
    )}</text>
    <text x="120" y="165" text-anchor="middle" font-family="Segoe UI, Arial" font-size="14" fill="rgba(255,255,255,0.85)">Tap to add</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function escapeXml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function defaultMenu() {
  return [
    { id: "idly", name: "Idly", price: 30, image: svgDataUri("Idly") },
    { id: "dosa", name: "Dosa", price: 60, image: svgDataUri("Dosa", "#a78bfa") },
    { id: "poori", name: "Poori", price: 55, image: svgDataUri("Poori", "#fbbf24") },
    { id: "vadai", name: "Vadai", price: 15, image: svgDataUri("Vadai", "#fb7185") },
    { id: "tea", name: "Tea", price: 12, image: svgDataUri("Tea", "#f97316") },
    { id: "coffee", name: "Coffee", price: 18, image: svgDataUri("Coffee", "#34d399") },
    { id: "juice", name: "Juice", price: 35, image: svgDataUri("Juice", "#60a5fa") },
  ];
}

function defaultSettings() {
  return {
    restaurantName: "Restaurant",
    upiId: "",
  };
}

// State
let menu = [];
let cart = [];
let sales = [];
let settings = defaultSettings();

// Elements
const $ = (id) => document.getElementById(id);

const elRestaurantName = $("restaurantName");
const elPrintRestaurantName = $("printRestaurantName");
const elMenuGrid = $("menuGrid");
const elMenuSearch = $("menuSearch");
const elCartList = $("cartList");
const elSubtotalText = $("subtotalText");
const elTotalText = $("totalText");
const elClearCartBtn = $("clearCartBtn");
const elPayNowBtn = $("payNowBtn");
const elCompleteSaleBtn = $("completeSaleBtn");
const elPrintBtn = $("printBtn");
const elPosHint = $("posHint");

const elQrWrap = $("qrWrap");
const elCloseQrBtn = $("closeQrBtn");
const elQrAmount = $("qrAmount");
const elQrUpi = $("qrUpi");
const elUpiLink = $("upiLink");
const elQrCodeMount = $("qrcode");

const elMenuTableBody = $("menuTableBody");
const elResetMenuBtn = $("resetMenuBtn");
const elMenuForm = $("menuForm");
const elFormTitle = $("formTitle");
const elCancelEditBtn = $("cancelEditBtn");
const elItemId = $("itemId");
const elItemName = $("itemName");
const elItemPrice = $("itemPrice");
const elItemImage = $("itemImage");
const elPreviewBtn = $("previewBtn");
const elPreviewCard = $("previewCard");

const elSettingsForm = $("settingsForm");
const elSettingsRestaurantName = $("settingsRestaurantName");
const elSettingsUpiId = $("settingsUpiId");
const elExportDataBtn = $("exportDataBtn");
const elImportDataBtn = $("importDataBtn");
const elImportFile = $("importFile");

const elMonthPicker = $("monthPicker");
const elExportReportBtn = $("exportReportBtn");
const elClearSalesBtn = $("clearSalesBtn");
const elStatOrders = $("statOrders");
const elStatRevenue = $("statRevenue");
const elStatAvg = $("statAvg");
const elOrdersList = $("ordersList");
const elTopItems = $("topItems");

const elPrintDate = $("printDate");
const elPrintItems = $("printItems");
const elPrintTotalText = $("printTotalText");

let qrInstance = null;

// Tabs
function initTabs() {
  const buttons = Array.from(document.querySelectorAll(".tab"));
  const panels = {
    pos: $("tab-pos"),
    manage: $("tab-manage"),
    report: $("tab-report"),
  };
  const activate = (name) => {
    for (const b of buttons) b.classList.toggle("isActive", b.dataset.tab === name);
    for (const [k, el] of Object.entries(panels)) el.classList.toggle("isActive", k === name);
    if (name === "report") renderReport();
    if (name === "manage") renderManage();
  };
  buttons.forEach((b) => b.addEventListener("click", () => activate(b.dataset.tab)));
}

// Menu render + click to cart
function renderMenu() {
  const q = (elMenuSearch.value || "").trim().toLowerCase();
  const items = q ? menu.filter((m) => m.name.toLowerCase().includes(q)) : menu;

  elMenuGrid.innerHTML = items
    .map(
      (m) => `
      <div class="menuItem" role="button" tabindex="0" data-id="${escapeAttr(m.id)}" title="Add ${escapeAttr(m.name)}">
        <div class="thumb"><img src="${escapeAttr(m.image || svgDataUri(m.name))}" alt="${escapeAttr(m.name)}"/></div>
        <div>
          <div class="miName">${escapeHtml(m.name)}</div>
          <div class="miMeta">
            <div class="pill mono">${rupees(m.price)}</div>
            <div class="pill">Add</div>
          </div>
        </div>
      </div>
    `
    )
    .join("");

  elMenuGrid.querySelectorAll(".menuItem").forEach((card) => {
    const add = () => addToCart(card.dataset.id);
    card.addEventListener("click", add);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") add();
    });
  });
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
function escapeAttr(s) {
  return escapeHtml(s).replaceAll("`", "&#096;");
}

function addToCart(menuId) {
  const item = menu.find((m) => m.id === menuId);
  if (!item) return;
  const row = cart.find((c) => c.id === menuId);
  if (row) row.qty += 1;
  else cart.push({ id: item.id, name: item.name, price: Number(item.price) || 0, qty: 1 });
  persistCart();
  renderCart();
  hint(`${item.name} added to cart.`);
}

function hint(message) {
  elPosHint.textContent = message || "";
  if (!message) return;
  clearTimeout(hint._t);
  hint._t = setTimeout(() => {
    elPosHint.textContent = "";
  }, 1800);
}

function persistCart() {
  save(STORAGE_KEYS.cart, cart);
}

function cartTotals() {
  const subtotal = cart.reduce((sum, r) => sum + r.price * r.qty, 0);
  const tax = 0;
  const total = subtotal + tax;
  return { subtotal, tax, total };
}

function renderCart() {
  if (!cart.length) {
    elCartList.innerHTML = `<div class="cartEmpty">Cart is empty. Tap an item to add.</div>`;
  } else {
    elCartList.innerHTML = cart
      .map(
        (r) => `
        <div class="cartRow" data-id="${escapeAttr(r.id)}">
          <div>
            <div class="cartName">${escapeHtml(r.name)}</div>
            <div class="muted mono">${rupees(r.price)} each</div>
          </div>
          <div class="right">
            <div class="qtyControls">
              <button class="qtyBtn" data-act="dec" aria-label="Decrease">−</button>
              <div class="qtyVal mono">${r.qty}</div>
              <button class="qtyBtn" data-act="inc" aria-label="Increase">+</button>
              <button class="qtyBtn" data-act="del" aria-label="Remove">×</button>
            </div>
            <div class="lineTotal mono">${rupees(r.price * r.qty)}</div>
          </div>
        </div>
      `
      )
      .join("");

    elCartList.querySelectorAll(".cartRow .qtyBtn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const row = btn.closest(".cartRow");
        const id = row?.dataset?.id;
        const act = btn.dataset.act;
        updateQty(id, act);
      });
    });
  }

  const { subtotal, total } = cartTotals();
  elSubtotalText.textContent = rupees(subtotal);
  elTotalText.textContent = rupees(total);

  syncPrintBill();
}

function updateQty(id, act) {
  const row = cart.find((c) => c.id === id);
  if (!row) return;
  if (act === "inc") row.qty += 1;
  if (act === "dec") row.qty = Math.max(1, row.qty - 1);
  if (act === "del") cart = cart.filter((c) => c.id !== id);
  persistCart();
  renderCart();
}

function clearCart() {
  cart = [];
  persistCart();
  renderCart();
  closeQr();
}

// QR Pay
function buildUpiUrl({ upiId, name, amount, note }) {
  const params = new URLSearchParams();
  params.set("pa", upiId || "");
  params.set("pn", name || "Restaurant");
  params.set("am", Number(amount || 0).toFixed(2));
  params.set("cu", "INR");
  if (note) params.set("tn", note);
  return `upi://pay?${params.toString()}`;
}

function openQr() {
  const { total } = cartTotals();
  if (!cart.length || total <= 0) {
    hint("Add items to cart first.");
    return;
  }
  elQrWrap.hidden = false;
  elQrAmount.textContent = rupees(total);
  elQrUpi.textContent = settings.upiId ? settings.upiId : "Not set";

  const upiUrl = settings.upiId
    ? buildUpiUrl({
        upiId: settings.upiId,
        name: settings.restaurantName || "Restaurant",
        amount: total,
        note: `Bill ${new Date().toLocaleString()}`,
      })
    : "";

  elUpiLink.href = upiUrl || "#";
  elUpiLink.classList.toggle("btnPrimary", Boolean(upiUrl));
  elUpiLink.textContent = upiUrl ? "Open UPI app" : "Set UPI ID first";

  elQrCodeMount.innerHTML = "";
  if (upiUrl && typeof QRCode !== "undefined") {
    qrInstance = new QRCode(elQrCodeMount, {
      text: upiUrl,
      width: 180,
      height: 180,
      correctLevel: QRCode.CorrectLevel.M,
    });
  } else {
    elQrCodeMount.innerHTML = `<div style="color:#000;font-family:Segoe UI,Arial;font-size:12px;padding:10px;">QR not available</div>`;
  }
}

function closeQr() {
  elQrWrap.hidden = true;
  elQrCodeMount.innerHTML = "";
  qrInstance = null;
}

// Complete sale -> save to monthly report
function completeSale() {
  const { total } = cartTotals();
  if (!cart.length || total <= 0) {
    hint("Nothing to complete.");
    return;
  }
  const order = {
    id: uid(),
    createdAt: nowIso(),
    items: cart.map((r) => ({ id: r.id, name: r.name, price: r.price, qty: r.qty })),
    total,
  };
  sales.unshift(order);
  save(STORAGE_KEYS.sales, sales);
  hint("Sale saved.");
  clearCart();
}

// Print
function syncPrintBill() {
  const { total } = cartTotals();
  const dt = new Date();
  elPrintDate.textContent = dt.toLocaleString();
  elPrintTotalText.textContent = rupees(total);
  elPrintItems.innerHTML = cart.length
    ? cart
        .map(
          (r) => `
        <div class="printRow">
          <div>${escapeHtml(r.name)} × ${r.qty}</div>
          <div class="mono">${rupees(r.price * r.qty)}</div>
        </div>
      `
        )
        .join("")
    : `<div class="muted">No items</div>`;
}

function doPrint() {
  if (!cart.length) {
    hint("Cart is empty.");
    return;
  }
  syncPrintBill();
  window.print();
}

// Manage menu CRUD
function renderManage() {
  elMenuTableBody.innerHTML = menu
    .map(
      (m) => `
      <tr data-id="${escapeAttr(m.id)}">
        <td>
          <div class="tableImg"><img src="${escapeAttr(m.image || svgDataUri(m.name))}" alt="${escapeAttr(m.name)}"/></div>
        </td>
        <td><strong>${escapeHtml(m.name)}</strong></td>
        <td class="right mono">${rupees(m.price)}</td>
        <td class="right">
          <button class="btn btnGhost" data-act="edit">Edit</button>
          <button class="btn btnDanger" data-act="del">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");

  elMenuTableBody.querySelectorAll("button[data-act]").forEach((b) => {
    b.addEventListener("click", () => {
      const tr = b.closest("tr");
      const id = tr?.dataset?.id;
      if (!id) return;
      if (b.dataset.act === "edit") startEdit(id);
      if (b.dataset.act === "del") deleteItem(id);
    });
  });

  elSettingsRestaurantName.value = settings.restaurantName || "";
  elSettingsUpiId.value = settings.upiId || "";
}

function resetForm() {
  elItemId.value = "";
  elItemName.value = "";
  elItemPrice.value = "";
  elItemImage.value = "";
  elFormTitle.textContent = "Add item";
  elCancelEditBtn.hidden = true;
  elPreviewCard.hidden = true;
  elPreviewCard.innerHTML = "";
}

function startEdit(id) {
  const m = menu.find((x) => x.id === id);
  if (!m) return;
  elItemId.value = m.id;
  elItemName.value = m.name;
  elItemPrice.value = String(m.price);
  elItemImage.value = m.image || "";
  elFormTitle.textContent = "Edit item";
  elCancelEditBtn.hidden = false;
  hint(`Editing ${m.name}`);
}

function deleteItem(id) {
  const m = menu.find((x) => x.id === id);
  if (!m) return;
  const ok = window.confirm(`Delete "${m.name}" from menu?`);
  if (!ok) return;
  menu = menu.filter((x) => x.id !== id);
  save(STORAGE_KEYS.menu, menu);

  cart = cart.filter((c) => c.id !== id);
  persistCart();

  renderMenu();
  renderCart();
  renderManage();
}

function upsertItem(form) {
  const id = (elItemId.value || "").trim();
  const name = (elItemName.value || "").trim();
  const price = Number(elItemPrice.value);
  const image = (elItemImage.value || "").trim();

  if (!name) return hint("Name required.");
  if (Number.isNaN(price) || price < 0) return hint("Valid price required.");

  const existingIdx = id ? menu.findIndex((m) => m.id === id) : -1;
  const item = {
    id: existingIdx >= 0 ? id : slug(name),
    name,
    price,
    image: image || svgDataUri(name),
  };

  if (existingIdx >= 0) menu[existingIdx] = item;
  else {
    if (menu.some((m) => m.id === item.id)) item.id = `${item.id}-${Math.random().toString(36).slice(2, 5)}`;
    menu.unshift(item);
  }
  save(STORAGE_KEYS.menu, menu);
  renderMenu();
  renderManage();
  resetForm();

  // If item exists in cart, sync name/price
  cart.forEach((c) => {
    if (c.id === item.id) {
      c.name = item.name;
      c.price = item.price;
    }
  });
  persistCart();
  renderCart();
  hint("Saved.");

  form?.reset?.();
}

function slug(s) {
  return String(s)
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/(^-|-$)/g, "")
    .slice(0, 32) || uid();
}

function previewItem() {
  const name = (elItemName.value || "").trim() || "Item";
  const price = Number(elItemPrice.value || 0);
  const image = (elItemImage.value || "").trim() || svgDataUri(name);
  elPreviewCard.hidden = false;
  elPreviewCard.innerHTML = `
    <div class="menuItem" style="cursor:default;">
      <div class="thumb"><img src="${escapeAttr(image)}" alt="${escapeAttr(name)}" /></div>
      <div>
        <div class="miName">${escapeHtml(name)}</div>
        <div class="miMeta">
          <div class="pill mono">${rupees(price)}</div>
          <div class="pill">Preview</div>
        </div>
      </div>
    </div>
  `;
}

// Settings + export/import
function saveSettings() {
  settings.restaurantName = (elSettingsRestaurantName.value || "").trim() || "Restaurant";
  settings.upiId = (elSettingsUpiId.value || "").trim();
  save(STORAGE_KEYS.settings, settings);
  applySettingsToUi();
  hint("Settings saved.");
}

function applySettingsToUi() {
  elRestaurantName.textContent = settings.restaurantName || "Restaurant";
  elPrintRestaurantName.textContent = settings.restaurantName || "Restaurant";
}

function exportData() {
  const payload = {
    version: 1,
    exportedAt: nowIso(),
    menu,
    sales,
    settings,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `restaurant-data-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function importData(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const payload = safeParse(reader.result, null);
    if (!payload || typeof payload !== "object") return hint("Invalid file.");
    if (Array.isArray(payload.menu)) menu = payload.menu;
    if (Array.isArray(payload.sales)) sales = payload.sales;
    if (payload.settings && typeof payload.settings === "object") settings = { ...defaultSettings(), ...payload.settings };
    save(STORAGE_KEYS.menu, menu);
    save(STORAGE_KEYS.sales, sales);
    save(STORAGE_KEYS.settings, settings);
    applySettingsToUi();
    renderMenu();
    renderCart();
    renderManage();
    renderReport();
    hint("Imported.");
  };
  reader.readAsText(file);
}

// Monthly report
function ensureMonthPicker() {
  const k = monthKey(nowIso());
  if (!elMonthPicker.value) elMonthPicker.value = k;
}

function salesForMonth(k) {
  return sales.filter((o) => monthKey(o.createdAt) === k);
}

function renderReport() {
  ensureMonthPicker();
  const k = elMonthPicker.value;
  const list = salesForMonth(k);
  const revenue = list.reduce((s, o) => s + (Number(o.total) || 0), 0);
  elStatOrders.textContent = String(list.length);
  elStatRevenue.textContent = rupees(revenue);
  elStatAvg.textContent = rupees(list.length ? revenue / list.length : 0);

  elOrdersList.innerHTML = list.length
    ? list
        .map((o) => {
          const when = new Date(o.createdAt).toLocaleString();
          const items = (o.items || [])
            .map((it) => `${it.name}×${it.qty}`)
            .slice(0, 8)
            .join(", ");
          const more = (o.items || []).length > 8 ? "…" : "";
          return `
          <div class="orderCard">
            <div class="orderHead">
              <div>
                <div><strong>${escapeHtml(when)}</strong></div>
                <div class="muted">Order ID: ${escapeHtml(o.id)}</div>
              </div>
              <div class="mono"><strong>${rupees(o.total)}</strong></div>
            </div>
            <div class="orderItems">${escapeHtml(items + more)}</div>
          </div>
        `;
        })
        .join("")
    : `<div class="cartEmpty">No sales in this month.</div>`;

  const counts = new Map();
  for (const o of list) {
    for (const it of o.items || []) {
      const key = it.name || it.id;
      const prev = counts.get(key) || { name: it.name || it.id, qty: 0, revenue: 0 };
      prev.qty += Number(it.qty) || 0;
      prev.revenue += (Number(it.qty) || 0) * (Number(it.price) || 0);
      counts.set(key, prev);
    }
  }
  const top = Array.from(counts.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);
  elTopItems.innerHTML = top.length
    ? top
        .map(
          (t) => `
        <div class="topRow">
          <div>
            <div><strong>${escapeHtml(t.name)}</strong></div>
            <div class="muted">Qty: ${t.qty}</div>
          </div>
          <div class="mono"><strong>${rupees(t.revenue)}</strong></div>
        </div>
      `
        )
        .join("")
    : `<div class="cartEmpty">No items yet.</div>`;
}

function exportReportCsv() {
  ensureMonthPicker();
  const k = elMonthPicker.value;
  const list = salesForMonth(k);
  const rows = [["order_id", "created_at", "total", "items"]];
  for (const o of list) {
    const items = (o.items || []).map((it) => `${it.name}x${it.qty}@${it.price}`).join(" | ");
    rows.push([o.id, o.createdAt, Number(o.total || 0).toFixed(2), items]);
  }
  const csv = rows.map((r) => r.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `monthly-sales-${k}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvCell(v) {
  const s = String(v ?? "");
  if (/[,"\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

function clearSales() {
  const ok = window.confirm("Clear all sales history? This cannot be undone.");
  if (!ok) return;
  sales = [];
  save(STORAGE_KEYS.sales, sales);
  renderReport();
  hint("Sales cleared.");
}

// Boot
function init() {
  menu = load(STORAGE_KEYS.menu, null) || defaultMenu();
  cart = load(STORAGE_KEYS.cart, []);
  sales = load(STORAGE_KEYS.sales, []);
  settings = { ...defaultSettings(), ...(load(STORAGE_KEYS.settings, {}) || {}) };

  save(STORAGE_KEYS.menu, menu);
  save(STORAGE_KEYS.cart, cart);
  save(STORAGE_KEYS.sales, sales);
  save(STORAGE_KEYS.settings, settings);

  applySettingsToUi();
  initTabs();

  elMenuSearch.addEventListener("input", renderMenu);
  elClearCartBtn.addEventListener("click", clearCart);
  elPayNowBtn.addEventListener("click", openQr);
  elCloseQrBtn.addEventListener("click", closeQr);
  elCompleteSaleBtn.addEventListener("click", completeSale);
  elPrintBtn.addEventListener("click", doPrint);

  elResetMenuBtn.addEventListener("click", () => {
    const ok = window.confirm("Reset menu to default items?");
    if (!ok) return;
    menu = defaultMenu();
    save(STORAGE_KEYS.menu, menu);
    renderMenu();
    renderManage();
    hint("Menu reset.");
  });

  elMenuForm.addEventListener("submit", (e) => {
    e.preventDefault();
    upsertItem(e.target);
  });
  elCancelEditBtn.addEventListener("click", resetForm);
  elPreviewBtn.addEventListener("click", previewItem);

  elSettingsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    saveSettings();
  });
  elExportDataBtn.addEventListener("click", exportData);
  elImportDataBtn.addEventListener("click", () => elImportFile.click());
  elImportFile.addEventListener("change", () => importData(elImportFile.files?.[0]));

  elMonthPicker.addEventListener("change", renderReport);
  elExportReportBtn.addEventListener("click", exportReportCsv);
  elClearSalesBtn.addEventListener("click", clearSales);

  renderMenu();
  renderCart();
  renderManage();
}

document.addEventListener("DOMContentLoaded", init);
