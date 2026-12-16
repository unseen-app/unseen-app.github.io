import { createCumulativeMeter, createSnapshotBatcher } from './cumulative-meter.mjs';
// Only bounded numeric aggregates live across requests. Never share I/O promises,
// request contexts, sockets or streams between Worker invocations.
const buffers = new Map();
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export function trafficIdentity(headers, target) {
  const raw = (headers?.get("x-unseen-device") || "").toLowerCase();
  const platform = headers?.get("x-unseen-platform");
  let host = String(target || "unknown").toLowerCase().replace(/\.$/, "");
  if (host.length > 253 || !/^[a-z0-9.:[\]-]+$/.test(host)) host = "unknown";
  return { device: UUID.test(raw) ? raw : "legacy", platform: UUID.test(raw) && ["android", "android-tv", "windows"].includes(platform) ? platform : "unknown", host };
}

export function metricIdentity(headers, target) {
  const version = headers?.get("x-unseen-version") || "unknown";
  return { ...trafficIdentity(headers, target), appVersion: /^[a-zA-Z0-9._+-]{1,32}$/.test(version) ? version : "unknown" };
}

// Exported factory also permits isolated tests, without a real timer or network.
export function createTrafficBatcher({ delay = 10000, now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const state = { days: new Map(), lease: null, retry: null, pausedUntil: 0 };
  return async function enqueue(relay, point, send) {
    if (point) {
      let day = state.days.get(point.day);
      if (!day) {
        // Reports older than two days are rejected by the collector anyway.
        for (const key of state.days.keys()) if (key < new Date(now() - 2 * 86400000).toISOString().slice(0, 10)) state.days.delete(key);
        day = { relay, id: crypto.randomUUID(), version: 2, day: point.day, up: 0, down: 0, connections: 0, entries: new Map() };
        state.days.set(point.day, day);
      }
      for (const field of ["up", "down", "connections"]) day[field] += point[field];
      let key = point.device + "/" + point.host;
      if (!day.entries.has(key) && day.entries.size >= 63) {
        point = { ...point, device: "legacy", platform: "unknown", host: "other" }; key = "legacy/other";
      }
      const entry = day.entries.get(key) || { device: point.device, platform: point.platform, host: point.host, up: 0, down: 0, connections: 0 };
      for (const field of ["up", "down", "connections"]) entry[field] += point[field];
      day.entries.set(key, entry);
    }
    if (state.lease || now() < state.pausedUntil) return;
    const lease = {}; state.lease = lease;
    try {
      // 10s coalescing + at most six 3s requests fits CF's 30s waitUntil limit.
      await sleep(delay);
      if (now() < state.pausedUntil) return;
      const oldest = new Date(now() - 2 * 86400000).toISOString().slice(0,10);
      if (state.retry && state.retry.day < oldest) state.retry = null;
      for (const key of state.days.keys()) if (key < oldest) state.days.delete(key);
      for (let round = 0; round < 3; round++) {
        const buffered = state.days.values().next().value;
        const batch = state.retry || (buffered && { ...buffered, entries: [...buffered.entries.values()] });
        if (!batch) break;
        if (!state.retry) state.days.delete(batch.day);
        state.retry = batch;
        let result, accepted = false;
        for (let attempt = 0; attempt < 2; attempt++) {
          try { result = await send(batch); accepted = true; break; } catch { /* retry with exactly the same ID */ }
        }
        if (!accepted) { state.pausedUntil = now() + 300000; break; }
        if (result?.pausedUntil) { state.pausedUntil = result.pausedUntil; break; }
        state.retry = null;
      }
    } catch { /* Statistics must never affect connectivity. */ }
    finally { if (state.lease === lease) state.lease = null; }
  };
}

export function createTrafficMeter({ relay, send, identity = trafficIdentity(null, "unknown"), schedule = p => { void p; }, interval = 120000, now = Date.now, batcher = undefined }) {
  if (!relay || !send) return { up() {}, down() {}, close() {} };
  if (!batcher) {
    if (!buffers.has(relay)) buffers.set(relay, createTrafficBatcher());
    batcher = buffers.get(relay);
  }
  let day = new Date(now()).toISOString().slice(0, 10), up = 0, down = 0, connections = 1, closed = false;
  const report = () => {
    if (!up && !down && !connections) return Promise.resolve();
    const task = batcher(relay, { day, up, down, connections, ...identity }, send);
    up = down = connections = 0; schedule(task); return task;
  };
  const add = (direction, bytes) => {
    if (closed || !Number.isSafeInteger(bytes) || bytes <= 0) return;
    const today = new Date(now()).toISOString().slice(0, 10);
    if (today !== day) { void report(); day = today; }
    if (direction === "up") up += bytes; else down += bytes;
  };
  const timer = setInterval(() => { void report(); }, interval);
  return { up: bytes => add("up", bytes), down: bytes => add("down", bytes), close() {
    if (closed) return Promise.resolve();
    closed = true; clearInterval(timer); return report();
  } };
}

// Счётчик выключен по умолчанию. На каждый кусок данных он делал Date +
// toISOString, запись в батчер и запрос в воркер статистики. Именно этот CPU
// упирался в лимит бесплатного тарифа (10 мс на запуск). Включить обратно —
// переменная METRICS_ENABLED="1" у воркера.
const OFF = Object.freeze({
  up() {}, down() {}, close() { return Promise.resolve(); },
  attempt() { return () => {}; }, error() {},
});

export function cloudflareMeter(env, ctx, request, target) {
  if (env?.METRICS_ENABLED !== "1") return OFF;
  const enabled = env?.METRICS_TOKEN && env?.METRICS_RELAY_ID && env?.USAGE_REPORTER;
  return createCumulativeMeter({
    // A final report must belong to this request's waitUntil lifetime. Sharing
    // a coalescing lease lets another closing WS own and lose its pending data.
    batcher: createSnapshotBatcher({ delay: 0 }),
    kind: target === "pool" ? "mux" : new URL(request.url).pathname === "/relay" && !request.headers.get("upgrade") ? "http" : "tcp",
    relay: enabled ? env.METRICS_RELAY_ID : null,
    identity: metricIdentity(request?.headers, target),
    schedule: p => ctx.waitUntil(p),
    send: enabled ? async data => {
      const response = await env.USAGE_REPORTER.fetch("https://metrics/api/report", {
        method: "POST", headers: { authorization: "Bearer " + env.METRICS_TOKEN, "content-type": "application/json" },
        body: JSON.stringify(data), signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) { await response.body?.cancel(); throw new Error("metrics rejected"); }
      return response.json();
    } : null,
  });
}
