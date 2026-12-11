import fs from "node:fs";
import path from "node:path";

const TEN_MINUTES = 10 * 60 * 1000;

export function createBudget(limits, now = () => Date.now(), filePath = "") {
  const state = {
    day: "",
    gemini: 0,
    grok: 0,
    ips: new Map(),
    speech: new Map(),
  };

  function restore() {
    if (!filePath) return;
    try {
      const saved = JSON.parse(fs.readFileSync(filePath, "utf8"));
      state.day = String(saved.day || "");
      state.gemini = Number(saved.gemini) || 0;
      state.grok = Number(saved.grok) || 0;
      state.ips = new Map(Array.isArray(saved.ips) ? saved.ips : []);
      state.speech = new Map(Array.isArray(saved.speech) ? saved.speech : []);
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
      ips: [...state.ips.entries()],
      speech: [...state.speech.entries()],
    });
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temporary = `${filePath}.tmp`;
    fs.writeFileSync(temporary, payload);
    fs.renameSync(temporary, filePath);
  }

  restore();

  function today(clock) {
    const day = new Date(clock).toISOString().slice(0, 10);
    if (state.day !== day) {
      state.day = day;
      state.gemini = 0;
      state.grok = 0;
      state.ips.clear();
      state.speech.clear();
    }
    return state;
  }

  function assistBucket(ip, clock) {
    const current = today(clock);
    let bucket = current.ips.get(ip);
    if (!bucket) {
      bucket = { stamps: [], day: 0 };
      current.ips.set(ip, bucket);
    }
    bucket.stamps = bucket.stamps.filter((stamp) => clock - stamp < TEN_MINUTES);
    return bucket;
  }

  function snapshot(clock = now()) {
    const current = today(clock);
    return {
      day: current.day,
      gemini: { used: current.gemini, cap: limits.geminiDaily },
      grok: { used: current.grok, cap: limits.grokDaily },
    };
  }

  function takeAssist(ip, clock = now()) {
    const bucket = assistBucket(ip || "unknown", clock);
    if (bucket.stamps.length >= limits.assistBurst) return false;
    if (bucket.day >= limits.assistDaily) return false;
    bucket.stamps.push(clock);
    bucket.day += 1;
    persist();
    return true;
  }

  function takeProvider(provider, clock = now()) {
    const current = today(clock);
    const cap = provider === "gemini" ? limits.geminiDaily : limits.grokDaily;
    if (current[provider] >= cap) return false;
    current[provider] += 1;
    persist();
    return true;
  }

  function takeSpeech(ip, clock = now()) {
    const current = today(clock);
    let stamps = current.speech.get(ip || "unknown") || [];
    stamps = stamps.filter((stamp) => clock - stamp < TEN_MINUTES);
    if (stamps.length >= limits.speechBurst) {
      current.speech.set(ip || "unknown", stamps);
      return false;
    }
    stamps.push(clock);
    current.speech.set(ip || "unknown", stamps);
    persist();
    return true;
  }

  return { snapshot, takeAssist, takeProvider, takeSpeech };
}
