const tokenKey = "voice-shopper-owner";
const login = document.querySelector("#login");
const desk = document.querySelector("#desk");
const logout = document.querySelector("#logout");
const rows = document.querySelector("#rows");
const form = document.querySelector("#item-form");
const formTitle = document.querySelector("#form-title");
const save = document.querySelector("#save");
const cancel = document.querySelector("#cancel");
const loginError = document.querySelector("#login-error");
const saveError = document.querySelector("#save-error");
const family = document.querySelector("#family");
const brands = document.querySelector("#brands");
const priceField = document.querySelector("#price-field");
const stockField = document.querySelector("#stock-field");

let items = [];

function token() {
  return sessionStorage.getItem(tokenKey) || "";
}

function showDesk(open) {
  login.hidden = open;
  desk.hidden = !open;
  logout.hidden = !open;
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token()) headers.Authorization = `Bearer ${token()}`;
  if (options.body) headers["Content-Type"] = "application/json";
  const response = await fetch(path, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401) {
    sessionStorage.removeItem(tokenKey);
    showDesk(false);
  }
  if (!response.ok) throw new Error(payload.error || "request failed");
  return payload;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

function field(name) {
  return form.elements[name];
}

function kidsOf(id) {
  return items.filter((item) => item.parentId === id);
}

function sellable(item) {
  return item?.price != null;
}

function isFamily(item) {
  const kids = kidsOf(item.id);
  if (!kids.length) return false;
  return kids.some((kid) => sellable(kid) || kidsOf(kid.id).some(sellable));
}

function variantFrom(item) {
  return {
    id: item.id,
    variant: item.variant || item.name,
    price: item.price ?? "",
    stock: item.stock ?? "",
    position: item.position || "",
    aliases: (item.aliases || []).join(", "),
  };
}

function blocksFor(item) {
  const kids = kidsOf(item.id);
  const brandRows = kids.filter((kid) => !sellable(kid) && kidsOf(kid.id).length);
  if (brandRows.length) {
    return brandRows.map((brand) => ({
      id: brand.id,
      name: brand.name,
      aliases: brand.aliases || [],
      variants: kidsOf(brand.id).map(variantFrom),
    }));
  }
  return [{ id: "", name: "", aliases: [], variants: kids.filter(sellable).map(variantFrom) }];
}

function blankVariant() {
  return { id: "", variant: "", price: "", stock: "", position: "", aliases: "" };
}

function variantRow(row) {
  const line = document.createElement("div");
  line.className = "variant-row";
  line.dataset.id = row.id || "";
  line.innerHTML = `
    <input class="v-name" placeholder="slim" value="${escapeHtml(row.variant)}">
    <input class="v-price" inputmode="decimal" placeholder="Price" value="${escapeHtml(row.price)}">
    <input class="v-stock" inputmode="numeric" placeholder="Stock" value="${escapeHtml(row.stock)}">
    <input class="v-position" placeholder="Bay" value="${escapeHtml(row.position)}">
    <input class="v-aliases" placeholder="Spoken names" value="${escapeHtml(row.aliases)}">
    <button type="button" class="quiet">Remove</button>`;
  line.querySelector("button").addEventListener("click", () => line.remove());
  return line;
}

function brandBlock(brand = { id: "", name: "", aliases: [], variants: [] }) {
  const box = document.createElement("fieldset");
  box.className = "brand";
  box.dataset.id = brand.id || "";
  box.dataset.aliases = JSON.stringify(brand.aliases || []);
  box.innerHTML = `
    <label>Brand <input class="brand-name" placeholder="Aavin — leave blank for tomato-style variants" value="${escapeHtml(brand.name)}"></label>
    <div class="variants"></div>
    <div class="row">
      <button type="button" class="quiet add-variant">Add variant</button>
      <button type="button" class="quiet remove-brand">Remove brand</button>
    </div>`;
  const list = box.querySelector(".variants");
  const variants = brand.variants.length ? brand.variants : [blankVariant()];
  for (const row of variants) list.append(variantRow(row));
  box.querySelector(".add-variant").addEventListener("click", () => list.append(variantRow(blankVariant())));
  box.querySelector(".remove-brand").addEventListener("click", () => {
    if (brands.children.length === 1) {
      box.dataset.id = "";
      box.dataset.aliases = "[]";
      box.querySelector(".brand-name").value = "";
      list.replaceChildren(variantRow(blankVariant()));
      return;
    }
    box.remove();
  });
  return box;
}

function setFamily(on) {
  field("hasVariants").checked = on;
  family.hidden = !on;
  priceField.hidden = on;
  stockField.hidden = on;
}

function fill(item) {
  field("id").value = item?.id || "";
  field("name").value = item?.name || "";
  field("section").value = item?.section || "";
  field("aisle").value = item?.aisle || "";
  field("side").value = item?.side || "";
  field("position").value = item?.position || "";
  field("price").value = item?.price ?? "";
  field("unit").value = item?.unit || "";
  field("stock").value = item?.stock ?? "";
  field("aliases").value = (item?.aliases || []).join(", ");
  field("byWeight").checked = Boolean(item?.byWeight);
  field("parentId").value = item?.parentId || "";
  field("variant").value = item?.variant || "";
  brands.replaceChildren();
  const grouped = item && isFamily(item);
  setFamily(Boolean(grouped));
  if (grouped) {
    for (const block of blocksFor(item)) brands.append(brandBlock(block));
  }
  formTitle.textContent = item ? `Edit ${item.name}` : "Add item";
  save.textContent = item ? "Save changes" : "Add item";
  cancel.hidden = !item && !field("hasVariants").checked;
}

function payload() {
  return {
    id: field("id").value,
    name: field("name").value,
    section: field("section").value,
    aisle: field("aisle").value,
    side: field("side").value,
    position: field("position").value,
    price: field("price").value,
    unit: field("unit").value,
    stock: field("stock").value,
    aliases: field("aliases").value,
    byWeight: field("byWeight").checked,
    parentId: field("parentId").value,
    variant: field("variant").value,
  };
}

function readBlocks() {
  return [...brands.querySelectorAll(".brand")].map((box) => ({
    id: box.dataset.id || "",
    name: box.querySelector(".brand-name").value.trim(),
    aliases: JSON.parse(box.dataset.aliases || "[]"),
    variants: [...box.querySelectorAll(".variant-row")].map((row) => ({
      id: row.dataset.id || "",
      variant: row.querySelector(".v-name").value.trim(),
      price: row.querySelector(".v-price").value,
      stock: row.querySelector(".v-stock").value,
      position: row.querySelector(".v-position").value,
      aliases: row.querySelector(".v-aliases").value,
    })).filter((row) => row.variant),
  }));
}

async function upsert(body) {
  if (body.id) {
    return api(`/api/catalog/items/${encodeURIComponent(body.id)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  }
  return api("/api/catalog/items", { method: "POST", body: JSON.stringify(body) });
}

function placeOf(parent) {
  return {
    section: parent.section,
    aisle: parent.aisle,
    side: parent.side,
    unit: parent.unit,
    byWeight: parent.byWeight,
  };
}

async function saveFamily() {
  const body = payload();
  body.price = "";
  body.stock = "";
  body.variant = "";
  const parent = await upsert(body);
  const kept = new Set([parent.id]);
  const blocks = readBlocks();
  const namedBrands = blocks.filter((block) => block.name);
  const groups = namedBrands.length ? namedBrands : [{ id: "", name: "", aliases: [], variants: blocks.flatMap((block) => block.variants) }];
  for (const block of groups) {
    let ownerId = parent.id;
    if (block.name) {
      const brand = await upsert({
        id: block.id,
        name: block.name,
        parentId: parent.id,
        price: "",
        stock: "",
        variant: "",
        aliases: [block.name, ...block.aliases.filter((alias) => alias !== block.name)],
        position: parent.position,
        ...placeOf(parent),
      });
      ownerId = brand.id;
      kept.add(brand.id);
    }
    for (const row of block.variants) {
      const existing = items.find((item) => item.id === row.id);
      const name = existing && existing.variant === row.variant
        ? existing.name
        : [block.name || parent.name, row.variant].join(" ");
      const saved = await upsert({
        id: row.id,
        name,
        parentId: ownerId,
        variant: row.variant,
        price: row.price,
        stock: row.stock,
        position: row.position || parent.position,
        aliases: row.aliases || row.variant,
        ...placeOf(parent),
      });
      kept.add(saved.id);
    }
  }
  const drop = [];
  const pending = new Set([parent.id]);
  while (pending.size) {
    const id = pending.values().next().value;
    pending.delete(id);
    for (const item of items) {
      if (item.parentId === id) pending.add(item.id);
    }
    if (id !== parent.id && !kept.has(id)) drop.push(id);
  }
  const depthOf = (id) => {
    let depth = 0;
    let cursor = items.find((item) => item.id === id);
    while (cursor?.parentId) {
      depth += 1;
      cursor = items.find((item) => item.id === cursor.parentId);
    }
    return depth;
  };
  const leavesFirst = [...drop].sort((a, b) => depthOf(b) - depthOf(a));
  for (const id of leavesFirst) {
    await api(`/api/catalog/items/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
}

function roleOf(item, depth) {
  if (sellable(item) && item.parentId) return "variant";
  if (depth > 0 && !sellable(item)) return "brand";
  if (isFamily(item)) return "parent";
  return "";
}

function renderRow(item, depth) {
  const tr = document.createElement("tr");
  tr.className = `depth-${depth}`;
  const price = item.price == null ? "—" : `₹${item.price}${item.unit ? ` / ${item.unit}` : ""}`;
  const stock = item.stock == null ? "—" : String(item.stock);
  const role = roleOf(item, depth);
  const label = item.variant && depth ? item.variant : item.name;
  tr.innerHTML = `<td>${role ? `<span class="tag">${role}</span>` : ""}${escapeHtml(label)}</td><td>${escapeHtml(item.aisle || "—")}</td><td>${escapeHtml(price)}</td><td>${escapeHtml(stock)}</td><td class="actions"></td>`;
  const cell = tr.querySelector(".actions");
  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "quiet";
  edit.textContent = "Edit";
  edit.addEventListener("click", () => {
    fill(item);
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "danger";
  remove.textContent = "Delete";
  remove.addEventListener("click", async () => {
    const extra = isFamily(item) || kidsOf(item.id).length ? " Its variants come with it." : "";
    if (!confirm(`Remove ${item.name} from the catalog?${extra}`)) return;
    await api(`/api/catalog/items/${encodeURIComponent(item.id)}`, { method: "DELETE" });
    if (field("id").value === item.id) fill(null);
    await loadItems();
  });
  cell.append(edit, remove);
  return tr;
}

function renderTree(item, depth, into) {
  into.push(renderRow(item, depth));
  const kids = kidsOf(item.id);
  const brandsFirst = kids.filter((kid) => !sellable(kid) && kidsOf(kid.id).length);
  const rest = kids.filter((kid) => !brandsFirst.includes(kid));
  for (const brand of brandsFirst) renderTree(brand, depth + 1, into);
  for (const kid of rest) renderTree(kid, depth + 1, into);
}

const shopForm = document.querySelector("#shop-form");
const shopStatus = document.querySelector("#shop-status");

async function loadShop() {
  const shop = await api("/api/catalog/shop");
  shopForm.elements.upiId.value = shop.upiId || "";
  shopForm.elements.payee.value = shop.payee || "";
}

async function loadItems() {
  const payloadItems = await api("/api/catalog/items");
  items = payloadItems.items || [];
  const drawn = [];
  const linked = new Set();
  const mark = (item) => {
    linked.add(item.id);
    for (const kid of kidsOf(item.id)) mark(kid);
  };
  for (const item of items.filter((row) => !row.parentId)) {
    renderTree(item, 0, drawn);
    mark(item);
  }
  for (const item of items) {
    if (!linked.has(item.id)) drawn.push(renderRow(item, 0));
  }
  rows.replaceChildren(...drawn);
}

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  const data = new FormData(event.currentTarget);
  try {
    const result = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: data.get("username"), password: data.get("password") }),
    });
    sessionStorage.setItem(tokenKey, result.token);
    showDesk(true);
    fill(null);
    await loadShop();
    await loadItems();
  } catch (error) {
    loginError.textContent = error.message;
  }
});

shopForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  shopStatus.textContent = "";
  try {
    const saved = await api("/api/catalog/shop", {
      method: "PUT",
      body: JSON.stringify({
        upiId: shopForm.elements.upiId.value,
        payee: shopForm.elements.payee.value,
      }),
    });
    shopForm.elements.upiId.value = saved.upiId || "";
    shopForm.elements.payee.value = saved.payee || "";
    shopStatus.textContent = saved.upiId ? "Saved. The bill will show this UPI code." : "Cleared. The bill has no UPI code.";
  } catch (error) {
    shopStatus.textContent = error.message;
  }
});

field("hasVariants").addEventListener("change", () => {
  setFamily(field("hasVariants").checked);
  if (field("hasVariants").checked && !brands.children.length) brands.append(brandBlock());
  cancel.hidden = !field("id").value && !field("hasVariants").checked;
});

document.querySelector("#add-brand").addEventListener("click", () => {
  brands.append(brandBlock());
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  saveError.textContent = "";
  try {
    if (field("hasVariants").checked) await saveFamily();
    else await upsert(payload());
    fill(null);
    await loadItems();
  } catch (error) {
    saveError.textContent = error.message;
  }
});

cancel.addEventListener("click", () => fill(null));
logout.addEventListener("click", () => {
  sessionStorage.removeItem(tokenKey);
  showDesk(false);
});

if (token()) {
  api("/api/auth/me").then(async () => {
    showDesk(true);
    fill(null);
    await loadShop();
    await loadItems();
  }).catch(() => showDesk(false));
}
