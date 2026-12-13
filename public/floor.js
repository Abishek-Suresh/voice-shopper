// One grocery floor, the same shape on every screen. A phone slides this plan
// sideways. It is never rearranged. Bay 1 is nearer checkout. Category lines are signs only.

import { floorSpots } from "./catalog-floor.js";

const signs = [
  { id: "A", name: "General Groceries", title: "general groceries", keys: ["general groceries", "general"], rows: ["Rice & Grains", "Pulses & Dal", "Flours & Atta", "Cooking Essentials"] },
  { id: "B", name: "Packaged Foods", title: "packaged foods", keys: ["packaged foods", "packaged", "bakery"], rows: ["Snacks & Namkeen", "Breakfast Cereals", "Biscuits & Cookies", "Health Foods"] },
  { id: "C", name: "Beverages", title: "beverages", keys: ["beverages", "beverage", "drinks"], rows: ["Tea & Coffee", "Juices & Drinks", "Soft Drinks", "Water"] },
  { id: "D", name: "Snacks", title: "snacks", keys: ["snacks", "snack"], rows: ["Chips & Crisps", "Namkeen", "Cookies & Bars", "Sweets"] },
  { id: "E", name: "Staples", title: "staples", keys: ["staples", "staple"], rows: ["Sugar & Salt", "Atta & Flour", "Spices & Masalas", "Condiments"] },
  { id: "F", name: "Personal Care", title: "personal care", keys: ["personal care", "personal"], rows: ["Soaps & Body", "Hair Care", "Oral Care", "Feminine Care"] },
  { id: "G", name: "Home Care", title: "home care", keys: ["home care", "homecare"], rows: ["Laundry Care", "Dishwashing", "Cleaning Sprays", "Air Fresheners"] },
  { id: "H", name: "Household Goods", title: "household goods", keys: ["household goods", "household"], rows: ["Kitchenware", "Storage", "Kitchen Tools", "Disposables"] },
];

function placedSpots(cardLeft, cardW, bayY, produceRect, dairyRect) {
  const spots = {};
  const zones = { produce: [], dairy: [] };
  for (const [id, spot] of Object.entries(floorSpots)) {
    if (spot.sectionId === "produce" || spot.sectionId === "dairy") zones[spot.sectionId].push([id, spot]);
    else {
      const index = spot.sectionId.charCodeAt(0) - 65;
      spots[id] = { sectionId: spot.sectionId, bay: spot.bay, x: cardLeft(index) + cardW - 8, y: bayY(spot.bay) };
    }
  }
  const pin = (ids, rect) => {
    const [x, y, w, h] = rect;
    const cols = Math.ceil(ids.length / 2);
    ids.forEach(([id, spot], i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      spots[id] = {
        sectionId: spot.sectionId,
        bay: spot.bay,
        x: Math.round(x + 18 + (cols === 1 ? 0 : col * ((w - 36) / (cols - 1)))),
        y: Math.round(y + 22 + row * (h - 44)),
      };
    });
  };
  pin(zones.produce, produceRect);
  pin(zones.dairy, dairyRect);
  return spots;
}

function wideLayout() {
  const cardY = 136;
  const cardW = 105;
  const cardH = 294;
  const pitch = 119;
  const cardX0 = 52;
  const cardLeft = (index) => cardX0 + index * pitch;
  const bayY = (bay) => {
    const n = Math.min(4, Math.max(1, Number(bay) || 1));
    return 200 + (4 - n) * 65;
  };
  const blocks = signs.map((block, index) => ({
    ...block,
    index,
    lane: cardLeft(index) + cardW + 7,
    rect: [cardLeft(index), cardY, cardW, cardH],
  }));
  return {
    name: "wide",
    w: 1040,
    h: 640,
    entrance: [48, 456],
    entrances: {
      left: { id: "left", name: "left entrance", x: 48, y: 456, label: "Left entrance" },
      right: { id: "right", name: "right entrance", x: 992, y: 456, label: "Right entrance" },
    },
    south: 456,
    north: 128,
    stroke: 12,
    casing: 22,
    arrow: 22,
    blocks,
    produce: {
      id: "produce", name: "Fresh Produce", title: "fresh produce",
      keys: ["fresh produce", "produce", "vegetables", "vegetable", "fruits", "fruit"],
      at: [332, 120], rect: [122, 32, 420, 88],
    },
    dairy: {
      id: "dairy", name: "Dairy & Frozen", title: "dairy",
      keys: ["dairy", "frozen"],
      at: [748, 120], rect: [552, 32, 392, 88],
    },
    wings: [
      ["wing storage", 28, 32, 86, 88, "Storage", "Back area"],
      ["wing staff", 952, 32, 64, 88, "Staff", "Area"],
    ],
    service: [52, 492, 76, 78, "Customer", "Service"],
    checkouts: [
      [180, 504, 158, 68, "Checkout", "Counter 1"],
      [392, 504, 158, 68, "Checkout", "Counter 2"],
      [604, 504, 158, 68, "Checkout", "Counter 3"],
      [816, 504, 158, 68, "Checkout", "Counter 4"],
    ],
    doors: [
      { id: "left", rect: [0, 448, 40, 192] },
      { id: "right", rect: [1000, 448, 40, 192] },
    ],
    spots: {
      onion: { sectionId: "produce", x: 200, y: 78, bay: 1 },
      tomato: { sectionId: "produce", x: 280, y: 78, bay: 2 },
      "tomato-country": { sectionId: "produce", x: 280, y: 78, bay: 2 },
      "tomato-bangalore": { sectionId: "produce", x: 360, y: 78, bay: 3 },
      banana: { sectionId: "produce", x: 450, y: 64, bay: 1 },
      papaya: { sectionId: "produce", x: 450, y: 96, bay: 2 },
      milk: { sectionId: "dairy", x: 640, y: 78, bay: 1 },
      aavin: { sectionId: "dairy", x: 640, y: 78, bay: 1 },
      "aavin-standard": { sectionId: "dairy", x: 640, y: 78, bay: 1 },
      "aavin-toned": { sectionId: "dairy", x: 750, y: 78, bay: 2 },
      "aavin-slim": { sectionId: "dairy", x: 860, y: 78, bay: 3 },
      "britannia-bread": { sectionId: "B", x: cardLeft(1) + cardW - 8, y: bayY(4), bay: 4 },
      "modern-bread": { sectionId: "B", x: cardLeft(1) + cardW - 8, y: bayY(4), bay: 4 },
      rice: { sectionId: "E", x: cardLeft(4) + cardW - 8, y: bayY(2), bay: 2 },
      ...placedSpots(cardLeft, cardW, bayY, [122, 32, 420, 88], [552, 32, 392, 88]),
    },
  };
}

const current = wideLayout();

export const MAP_W = current.w;
export const MAP_H = current.h;
export const ENTRANCES = current.entrances;
export const ENTRANCE = current.entrance;
export function entrancePoint(side) {
  return ENTRANCES[side] || null;
}

export function entranceSide(text) {
  const raw = String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  const right = /\b(right|valathu|valath|valadhu|dahina|dahine|dayan)\b|வலது|दायां|दायाँ|दाएं|दायें|വലത്|కుడి|ಬಲ/.test(raw);
  const left = /\b(left|idathu|idath|edathu|edam|bayen|bayein|bayan|baaya|baayen)\b|இடது|बायां|बायाँ|बाएं|बायें|ഇടത്|ఎడమ|ಎಡ/.test(raw);
  let side = null;
  if (right && !left) side = "right";
  else if (left && !right) side = "left";
  else if (/\b(entrance|door)\s*(2|two)\b/.test(raw)) side = "right";
  else if (/\b(entrance|door)\s*(1|one)\b/.test(raw)) side = "left";
  if (!side) return null;
  const onlySide = /^(the )?(left|right|idathu|idath|edathu|edam|valathu|valath|valadhu|bayen|bayein|bayan|baaya|baayen|dahina|dahine|dayan)( entrance| door| வாசல்)?$/;
  const mentionsDoor = /entrance|door|வாசல்|दरवाज|വാതിൽ|ద్వార|ಬಾಗಿಲ/;
  if (onlySide.test(raw) || mentionsDoor.test(raw)) return side;
  return null;
}

function nearestGap(x) {
  return current.blocks.reduce((best, block) => (
    Math.abs(block.lane - x) < Math.abs(best - x) ? block.lane : best
  ), current.blocks[0].lane);
}

export function spotOf(item) {
  if (!item || item.stock === 0) return null;
  const spot = current.spots[item.id];
  if (!spot) return null;
  return { ...spot, lane: nearestGap(spot.x) };
}

function dedupe(points) {
  return points.filter((point, index) => {
    const prev = points[index - 1];
    return !prev || Math.abs(prev[0] - point[0]) >= 0.5 || Math.abs(prev[1] - point[1]) >= 0.5;
  });
}

function routePoints(from, dest) {
  const start = from && Number.isFinite(from.x) && Number.isFinite(from.y)
    ? [from.x, from.y]
    : current.entrance;
  if (Math.hypot(dest[0] - start[0], dest[1] - start[1]) < 8) return [[dest[0], dest[1]]];
  const out = [[start[0], start[1]]];
  const sGap = nearestGap(start[0]);
  const dGap = nearestGap(dest[0]);
  if (Math.abs(start[0] - sGap) > 0.5) out.push([sGap, start[1]]);
  if (out[out.length - 1][1] < current.north) out.push([sGap, current.north]);
  if (sGap !== dGap) {
    if (Math.abs(out[out.length - 1][1] - current.south) > 2) out.push([sGap, current.south]);
    out.push([dGap, current.south]);
  }
  if (Math.abs(dest[1] - out[out.length - 1][1]) > 2) out.push([dGap, dest[1]]);
  out.push([dest[0], dest[1]]);
  return dedupe(out);
}

function zoneById(id) {
  return [...current.blocks, current.produce, current.dairy].find((zone) => zone.id === id) || null;
}

function zoneSpot(id, bay) {
  const zone = zoneById(id);
  if (!zone) return null;
  if (zone.at) return { sectionId: zone.id, x: zone.at[0], y: zone.at[1] };
  const n = Number(bay);
  if (n >= 1 && n <= 4) return { sectionId: zone.id, x: zone.lane, y: 200 + (4 - n) * 65 };
  const [, y, , h] = zone.rect;
  return { sectionId: zone.id, x: zone.lane, y: Math.round(y + h / 2) };
}

export function floorZones() {
  return [...current.blocks, current.produce, current.dairy].map((zone) => ({
    id: zone.id,
    name: zone.name,
    title: zone.title,
  }));
}

function hasPhrase(raw, phrase) {
  const body = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(?:^|\\b)${body}(?:\\b|$)`, "i").test(raw);
}

function rowPhrase(row) {
  return String(row || "").toLowerCase().replace(/\s*&\s*/g, " and ").trim();
}

const rowPins = {
  F: {
    "oral care": { bay: 2, pinId: "colgate" },
    "hair care": { bay: 3, pinId: "clinic-plus" },
    "soaps and body": { bay: 4, pinId: "lux" },
    "feminine care": { bay: 1, pinId: "whisper" },
  },
};

export function zoneRowPin(zoneId, row) {
  const phrase = rowPhrase(row);
  if (!phrase) return null;
  return rowPins[zoneId]?.[phrase] || null;
}

export function matchZone(text) {
  const raw = String(text || "").toLowerCase();
  if (!raw.trim()) return null;
  const keys = [];
  for (const zone of [...current.blocks, current.produce, current.dairy]) {
    for (const key of [zone.name, zone.title, ...(zone.keys || [])]) {
      const phrase = String(key || "").toLowerCase().trim();
      if (phrase.length >= 4) keys.push({ phrase, zone, row: "" });
    }
    for (const row of zone.rows || []) {
      const phrase = rowPhrase(row);
      if (phrase.length >= 4) keys.push({ phrase, zone, row: String(row || "").trim() });
    }
  }
  keys.sort((a, b) => b.phrase.length - a.phrase.length);
  const hit = keys.find((row) => hasPhrase(raw, row.phrase));
  if (!hit) return null;
  return { id: hit.zone.id, name: hit.zone.name, row: hit.row || "" };
}

export function routeTo(item, from = null) {
  const spot = item?.zoneId
    ? zoneSpot(item.zoneId, item.bay)
    : spotOf(item?.pinId ? { id: item.pinId, stock: 1 } : item);
  if (!spot) return null;
  const dest = [spot.x, spot.y];
  return {
    points: routePoints(from, dest),
    x: dest[0],
    y: dest[1],
    sectionId: spot.sectionId,
  };
}

export function routePath(points) {
  if (!points || points.length < 2) return "";
  const drawn = points.map((point) => [point[0], point[1]]);
  const end = drawn[drawn.length - 1];
  const prev = drawn[drawn.length - 2];
  const dx = end[0] - prev[0];
  const dy = end[1] - prev[1];
  const length = Math.hypot(dx, dy) || 1;
  const stop = Math.max(0, length - 18) / length;
  drawn[drawn.length - 1] = [prev[0] + dx * stop, prev[1] + dy * stop];
  return drawn.map((point, index) => `${index ? "L" : "M"}${Math.round(point[0])} ${Math.round(point[1])}`).join(" ");
}

export function herePoint(text) {
  const raw = String(text || "").toLowerCase();
  if (!/\b(i am at|i'm at|im at|standing at)\b/.test(raw)) return null;
  const side = entranceSide(raw);
  if (side && /\b(entrance|door)\b|வாசல்|दरवाज|വാതിൽ|ద్వార|ಬಾಗಿಲ/.test(raw)) {
    const door = current.entrances[side];
    return { name: door.name, x: door.x, y: door.y, sectionId: null, entrance: side };
  }
  if (/\b(entrance|door)\b/.test(raw)) return null;
  const zones = [...current.blocks, current.produce, current.dairy].flatMap((zone) => (
    zone.keys.map((key) => ({ key, zone }))
  ));
  zones.sort((a, b) => b.key.length - a.key.length);
  const hit = zones.find((zone) => raw.includes(zone.key));
  if (!hit) return null;
  const at = hit.zone.at || [hit.zone.lane, current.south];
  return { name: hit.zone.title, x: at[0], y: at[1], sectionId: hit.zone.id };
}

function box(x, y, w, h) {
  return `left:${(x / current.w) * 100}%;top:${(y / current.h) * 100}%;width:${(w / current.w) * 100}%;height:${(h / current.h) * 100}%`;
}

function checkoutWing(x, y, w, h, title, note) {
  const wing = document.createElement("div");
  wing.className = "checkout";
  wing.style.cssText = box(x, y, w, h);
  const label = document.createElement("p");
  label.textContent = title;
  const sub = document.createElement("p");
  sub.textContent = note;
  const row = document.createElement("div");
  row.className = "tills";
  const till = document.createElement("span");
  till.className = "till";
  row.append(till);
  wing.append(label, sub, row);
  return wing;
}

function sectionCard(block) {
  const card = document.createElement("article");
  card.className = "aisle bay-card";
  card.dataset.aisle = block.id;
  card.style.cssText = box(...block.rect);
  const head = document.createElement("header");
  head.textContent = `${block.id}. ${block.name}`;
  const list = document.createElement("ol");
  for (const row of block.rows) {
    const item = document.createElement("li");
    const swatch = document.createElement("span");
    swatch.className = "bay-swatch";
    swatch.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = row;
    item.append(swatch, label);
    list.append(item);
  }
  card.append(head, list);
  return card;
}

function banner(zone) {
  const node = document.createElement("section");
  node.className = `aisle zone-banner ${zone.id}`;
  node.dataset.aisle = zone.id;
  node.style.cssText = box(...zone.rect);
  const heading = document.createElement("p");
  heading.textContent = zone.name;
  const sub = document.createElement("p");
  sub.textContent = zone.id === "produce" ? "Vegetables & Fruits" : "Milk, curd, frozen";
  node.append(heading, sub);
  return node;
}

function chip(className, x, y, w, h, title, note) {
  const node = document.createElement("div");
  node.className = className;
  node.style.cssText = box(x, y, w, h);
  const heading = document.createElement("p");
  heading.textContent = title;
  node.append(heading);
  if (note) {
    const sub = document.createElement("p");
    sub.textContent = note;
    node.append(sub);
  }
  return node;
}

export function renderFloor(root) {
  if (!root || typeof document === "undefined") return;
  const host = root.closest?.("#floor") || (root.id === "floor" ? root : root.parentElement);
  if (!host) return;
  host.replaceChildren();
  const plan = document.createElement("div");
  plan.className = `store-plan is-${current.name}`;
  plan.style.aspectRatio = `${current.w} / ${current.h}`;
  plan.style.setProperty("--route-line", String(current.stroke));
  plan.style.setProperty("--route-case", String(current.casing));
  for (const wing of current.wings) plan.append(chip(...wing));
  plan.append(banner(current.produce), banner(current.dairy));
  for (const block of current.blocks) plan.append(sectionCard(block));
  if (current.service) plan.append(chip("service", ...current.service));
  for (const till of current.checkouts) plan.append(checkoutWing(...till));
  for (const door of current.doors) {
    const node = document.createElement("p");
    node.className = "entrance-label";
    node.dataset.door = door.id;
    node.style.cssText = box(...door.rect);
    node.textContent = current.entrances[door.id].label;
    plan.append(node);
  }

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "store-map");
  svg.setAttribute("viewBox", `0 0 ${current.w} ${current.h}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Supermarket floor plan");
  const arrow = current.arrow;
  svg.innerHTML = `
    <g id="route" class="route hidden">
      <path id="route-casing" class="route-casing" d=""></path>
      <path id="route-line" class="route-line" d=""></path>
    </g>
    <g id="you" class="you hidden" transform="translate(${current.entrance[0]},${current.entrance[1]})">
      <circle class="you-ring" r="${arrow}"></circle>
      <polygon class="you-arrow" points="0,${-arrow + 2} ${arrow * 0.62},${arrow * 0.7} ${-arrow * 0.62},${arrow * 0.7}"></polygon>
    </g>
    <g id="marker" class="marker hidden">
      <circle class="pin-back" r="${Math.round(arrow * 0.72)}"></circle>
      <circle class="pin-dot" r="${Math.round(arrow * 0.32)}"></circle>
    </g>`;
  plan.append(svg);
  host.append(plan);
}
