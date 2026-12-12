// The arrow rides the walking route. A step moves it forward along that line.

export const STEP_PX = 22;

export function pathLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
}

export function poseAt(points, distance) {
  if (!points?.length) return null;
  const total = pathLength(points);
  let left = Math.max(0, Math.min(distance, total));
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= len || i === points.length - 1) {
      const t = len ? Math.min(1, left / len) : 1;
      const deg = (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180) / Math.PI;
      return {
        x: a[0] + (b[0] - a[0]) * t,
        y: a[1] + (b[1] - a[1]) * t,
        deg,
        done: distance >= total - 0.5,
      };
    }
    left -= len;
  }
  const last = points[points.length - 1];
  return { x: last[0], y: last[1], deg: 0, done: true };
}

// Phone acceleration sits near 9.8 at rest. A step is a short peak above that.
export function createStepCounter() {
  let armed = true;
  let last = 0;
  return {
    push(mag, time) {
      const t = Number(time) || 0;
      if (mag >= 12.2 && armed && t - last >= 280) {
        armed = false;
        last = t;
        return true;
      }
      if (mag <= 10.4) armed = true;
      return false;
    },
  };
}
