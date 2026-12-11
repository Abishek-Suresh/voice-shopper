// Walkable lanes beside each shelf. y grows downward; front is the end nearer the door.
const lanes = {
  1: { x: 136, front: 300, back: 214 },
  3: { x: 136, front: 132, back: 84 },
  4: { x: 228, front: 286, back: 214 },
  6: { x: 228, front: 124, back: 84 },
};

const entrance = [180, 424];
const door = [180, 392];

function along(position) {
  const text = String(position || "").toLowerCase();
  if (/near the entrance|near the front/.test(text)) return 0.12;
  if (/first bay|first tomato/.test(text)) return 0.28;
  if (/tomato bay/.test(text)) return 0.4;
  if (/second|halfway|middle|milk shelves/.test(text)) return 0.55;
  if (/third bay/.test(text)) return 0.72;
  if (/end of the aisle|near the back/.test(text)) return 0.9;
  return 0.5;
}

function dedupe(points) {
  return points.filter((point, index) => {
    const prev = points[index - 1];
    return !prev || prev[0] !== point[0] || prev[1] !== point[1];
  });
}

export function routeTo(item, from = null) {
  const lane = item && item.stock !== 0 ? lanes[String(item.aisle)] : null;
  if (!lane) return null;
  const y = Math.round(lane.front + (lane.back - lane.front) * along(item.position));
  const dest = [lane.x, y];
  const here = from && Number.isFinite(from.x) && Number.isFinite(from.y) ? [from.x, from.y] : null;
  let points;
  if (!here) {
    points = [entrance, door];
    if (Math.abs(y - door[1]) > 8) points.push([door[0], y]);
    points.push(dest);
  } else {
    const spine = door[0];
    points = [here];
    if (here[0] !== spine) points.push([spine, here[1]]);
    if (points[points.length - 1][1] !== y) points.push([spine, y]);
    points.push(dest);
  }
  return { points: dedupe(points), x: dest[0], y: dest[1] };
}

export function routePath(points) {
  if (!points || points.length < 2) return "";
  const drawn = points.slice();
  const end = drawn[drawn.length - 1];
  const prev = drawn[drawn.length - 2];
  const dx = end[0] - prev[0];
  const dy = end[1] - prev[1];
  const length = Math.hypot(dx, dy) || 1;
  const stop = Math.max(0, length - 16) / length;
  drawn[drawn.length - 1] = [
    Math.round(prev[0] + dx * stop),
    Math.round(prev[1] + dy * stop),
  ];
  return drawn.map((point, index) => `${index ? "L" : "M"}${point[0]} ${point[1]}`).join(" ");
}
