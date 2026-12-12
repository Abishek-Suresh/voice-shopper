import fs from "node:fs";
import path from "node:path";

const TEN_MINUTES = 10 * 60 * 1000;

function bucketMap(saved) {
  const map = new Map();
  for (const entry of Array.isArray(saved) ? saved : []) {
    const [key, value] = entry;
    if (Array.isArray(value)) map.set(key, { stamps: value, day: value.length });
    else if (value && typeof value === "object") {
      map.set(key, { stamps: Array.isArray(value.stamps) ? value.stamps : [], day: Number(value.day) || 0 });
    }
  }
  return map;
}

export function createBudget(limits, now = () => Date.now(), filePath = "") {
  const caps = {
    geminiDaily: limits.geminiDaily,
    grokDaily: limits.grokDaily,
    assistBurst: limits.assistBurst,
    assistDaily: limits.assistDaily,
    speechBurst: limits.speechBurst,
    speechDaily: limits.speechDaily ?? 200,
    loginBurst: limits.loginBurst ?? 8,
    loginDaily: limits.loginDaily ?? 30,
    transcribeBurst: limits.transcribeBurst ?? 8,
    transcribeDaily: limits.transcribeDaily ?? 24,
    moveBurst: limits.moveBurst ?? 30,
    moveDaily: limits.moveDaily ?? 200,
    moveShopDaily: limits.moveShopDaily ?? 800,
  };
  const state = {
    day: "",
    gemini: 0,
    grok: 0,
    moves: 0,
    ips: new Map(),
    speech: new Map(),
    logins: new Map(),
    transcribe: new Map(),
    stock: new Map(),
  };

  function restore() {
    if (!filePath) return;
    try {
      const saved = JSON.parse(fs.readFileSync(filePath, "utf8"));
      state.day = String(saved.day || "");
      state.gemini = Number(saved.gemini) || 0;
      state.grok = Number(saved.grok) || 0;
      state.moves = Number(saved.moves) || 0;
      state.ips = bucketMap(saved.ips);
      state.speech = bucketMap(saved.speech);
      state.logins = bucketMap(saved.logins);
      state.transcribe = bucketMap(saved.transcribe);
      state.stock = bucketMap(saved.stock);
    } catch {
      /* a missing file starts the day at zero */
    }
  }

  function persist() {
    if (!filePath) return;
    const payload = JSON.stringify({
      day: state.day,
      gemini: state.gemini,
      grok: state.grok,
      moves: state.moves,
      ips: [...state.ips.entries()],
      speech: [...state.speech.entries()],
      logins: [...state.logins.entries()],
      transcribe: [...state.transcribe.entries()],
      stock: [...state.stock.entries()],
    });
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temporary = `${filePath}.tmp`;
    fs.writeFileSync(temporary, payload);
    fs.renameSync(temporary, filePath);
  }

  function withLock(change) {
    if (!filePath) return change();
    const lock = `${filePath}.lock`;
    const started = Date.now();
    let fd;
    while (true) {
      try {
        fd = fs.openSync(lock, "wx");
        break;
      } catch (error) {
        if (error.code !== "EEXIST" || Date.now() - started > 2000) throw error;
        try {
          if (Date.now() - fs.statSync(lock).mtimeMs > 5000) fs.unlinkSync(lock);
        } catch {
          /* the other writer released it */
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
      }
    }
    try {
      return change();
    } finally {
      fs.closeSync(fd);
      fs.unlinkSync(lock);
    }
  }

  restore();

  function today(clock) {
    const day = new Date(clock).toISOString().slice(0, 10);
    if (state.day !== day) {
      state.day = day;
      state.gemini = 0;
      state.grok = 0;
      state.moves = 0;
      state.ips.clear();
      state.speech.clear();
      state.logins.clear();
      state.transcribe.clear();
      state.stock.clear();
    }
    return state;
  }

  function touch(map, ip, clock) {
    const current = today(clock);
    let bucket = map.get(ip);
    if (!bucket || Array.isArray(bucket)) bucket = { stamps: [], day: 0 };
    bucket.stamps = bucket.stamps.filter((stamp) => clock - stamp < TEN_MINUTES);
    map.set(ip, bucket);
    current;
    return bucket;
  }

  function takeBucket(map, ip, burst, daily, clock) {
    const bucket = touch(map, ip || "unknown", clock);
    if (bucket.stamps.length >= burst) return false;
    if (bucket.day >= daily) return false;
    bucket.stamps.push(clock);
    bucket.day += 1;
    persist();
    return true;
  }

  function snapshot(clock = now()) {
    const current = today(clock);
    return {
      day: current.day,
      gemini: { used: current.gemini, cap: caps.geminiDaily },
      grok: { used: current.grok, cap: caps.grokDaily },
    };
  }

  function takeAssist(ip, clock = now()) {
    return withLock(() => {
      restore();
      return takeBucket(state.ips, ip, caps.assistBurst, caps.assistDaily, clock);
    });
  }

  function takeProvider(provider, clock = now()) {
    return withLock(() => {
      restore();
      const current = today(clock);
      const cap = provider === "gemini" ? caps.geminiDaily : caps.grokDaily;
      if (current[provider] >= cap) return false;
      current[provider] += 1;
      persist();
      return true;
    });
  }

  function takeSpeech(ip, clock = now()) {
    return withLock(() => {
      restore();
      return takeBucket(state.speech, ip, caps.speechBurst, caps.speechDaily, clock);
    });
  }

  function takeLogin(ip, clock = now()) {
    return withLock(() => {
      restore();
      return takeBucket(state.logins, ip, caps.loginBurst, caps.loginDaily, clock);
    });
  }

  function takeTranscribe(ip, clock = now()) {
    return withLock(() => {
      restore();
      return takeBucket(state.transcribe, ip, caps.transcribeBurst, caps.transcribeDaily, clock);
    });
  }

  function takeMove(ip, clock = now()) {
    return withLock(() => {
      restore();
      const current = today(clock);
      if (current.moves >= caps.moveShopDaily) return false;
      const bucket = touch(current.stock, ip || "unknown", clock);
      if (bucket.stamps.length >= caps.moveBurst) return false;
      if (bucket.day >= caps.moveDaily) return false;
      bucket.stamps.push(clock);
      bucket.day += 1;
      current.moves += 1;
      persist();
      return true;
    });
  }

  return { snapshot, takeAssist, takeProvider, takeSpeech, takeLogin, takeTranscribe, takeMove };
}
