import { createCumulativeMeter } from './cumulative-meter.mjs';
import { metricIdentity as trafficIdentity } from "./traffic-meter.mjs";

/**
 * Trial TCP-over-WebSocket relay for the Android SNI Proxy.
 *
 * Workers cannot dial Cloudflare-hosted destinations. This trial uses
 * Deno's outbound TCP while preserving the browser's original TLS.
 *
 * Requires RELAY_TOKEN. Targets are NOT restricted by default: any host on
 * ports 80/443 is allowed, private and reserved addresses are refused. Set
 * RELAY_TARGETS to a comma-separated list to narrow the node down again.
 *
 * Протокол — как у воркера Cloudflare, чтобы sni_proxy.py не менялся:
 *   WS   /relay?dst=<ip|host>&port=443[&tls=1][&quiet=1][&dbg=1]
 *   GET  /relay?dst=...&port=443        контроль: открыть сокет и отдать JSON
 *   GET  /                              справка
 *
 * Запуск локально:
 *   deno run --allow-net deno-relay/main.ts
 * Деплой:
 *   deno deploy deno-relay
 */
const DEFAULT_DST = "rutracker.org";
const DEFAULT_PORT = 443;
const MAX_QUEUED_BYTES = 2 * 1024 * 1024;
/**
 * Список целей — НЕОБЯЗАТЕЛЬНОЕ сужение, а не белый список по умолчанию.
 *
 * Раньше тут лежал вшитый список одиннадцати имён, и узел брал только их.
 * Пока список был закрыт, каждый новый сайт требовал правки узла и
 * перевыкладки — а нужен этот узел именно для сайтов ЗА Cloudflare: воркерам
 * Cloudflare ходить в свои же диапазоны запрещено (ошибка 1042), поэтому
 * телефон для таких целей остаётся без рабочего пути.
 *
 * Теперь по умолчанию узел открыт: цель закрывают токен, порты 80/443 и
 * запрет на частные и служебные адреса (см. [forbiddenTarget]). Задай
 * RELAY_TARGETS списком имён через запятую — и вернётся прежнее сужение.
 */
const TARGETS = (Deno.env.get("RELAY_TARGETS") || "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

/** Частные и служебные сети: внутрь чужой локалки узел не ходит. */
const PRIVATE_CIDRS = [
  "0.0.0.0/8", // «эта сеть»
  "10.0.0.0/8", // частная
  "100.64.0.0/10", // CGNAT
  "127.0.0.0/8", // loopback
  "169.254.0.0/16", // link-local, включая метаданные 169.254.169.254
  "172.16.0.0/12", // частная
  "192.0.0.0/24", // служебная
  "192.168.0.0/16", // частная
  "198.18.0.0/15", // benchmarks
  "224.0.0.0/4", // multicast
  "240.0.0.0/4", // reserved + broadcast
];

function ipToInt(s: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  let v = 0;
  for (let i = 1; i <= 4; i++) {
    const o = Number(m[i]);
    if (o > 255) return null;
    v = v * 256 + o;
  }
  return v;
}

function inCidr(ip: string, cidr: string): boolean {
  const [net, bitsRaw] = cidr.split("/");
  const bits = Number(bitsRaw ?? 32);
  const a = ipToInt(ip);
  const n = ipToInt(net);
  if (a === null || n === null || !(bits > 0 && bits <= 32)) return false;
  const shift = 32 - bits;
  return Math.floor(a / 2 ** shift) === Math.floor(n / 2 ** shift);
}

/**
 * Цели, внутрь которых узел не пойдёт, даже когда список имён пуст.
 *
 * Токен релея вшит в APK и потому считай что публичен: без этой проверки
 * любой желающий тянулся бы через узел к служебным адресам вроде
 * 169.254.169.254. Имена тут не проверяются — их резолвит сам connect(),
 * поэтому закрыты литералы и localhost.
 */
function forbiddenTarget(host: string): boolean {
  if (host.includes(":")) return true; // у IPv6-литералов проверок здесь нет
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (ipToInt(host) === null) return false;
  return PRIVATE_CIDRS.some((c) => inCidr(host, c));
}

const USAGE = `deno-relay — TCP-over-WebSocket релей для sni_proxy.py

  WS   /relay?dst=<ip|host>&port=443[&tls=1]
  GET  /relay?dst=<ip|host>&port=443      контроль: открыть сокет, отдать JSON
  GET  /                                  эта справка
`;

function errInfo(e: unknown): { name: string; message: string } {
  if (!e) return { name: "Error", message: "unknown" };
  const anyE = e as { name?: string; message?: string };
  return {
    name: anyE.name || "Error",
    message: String(anyE.message ?? e),
  };
}

function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function openTarget(
  dst: string,
  port: number,
  tls: boolean,
): Promise<Deno.Conn> {
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const opening = tls
    ? Deno.connectTls({ hostname: dst, port })
    : Deno.connect({ hostname: dst, port });
  // Close a connection that completes after the deadline; racing alone leaks it.
  const pending = opening.then((conn) => {
    if (expired) {
      conn.close();
      throw new Error("target connect timed out");
    }
    return conn;
  });
  try {
    return await Promise.race([
      pending,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          expired = true;
          reject(new Error("target connect timed out"));
        }, 10_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Связка: соединение к цели + пометка закрытия + очередь записи. */
type Link = { conn: Deno.Conn; closed: boolean; chain: Promise<void> };

/**
 * Записать буфер ЦЕЛИКОМ.
 *
 * Deno.Conn.write возвращает число записанных байт и МОЖЕТ записать меньше,
 * чем дали: это обычный сисколл, а не поток. Если проигнорировать остаток,
 * хвост кадра молча теряется — а для MTProto (потоковый шифр) и для файла это
 * и есть та самая «отправка не работает»: байты вроде ушли, а на той стороне
 * другая картина. Поэтому дописываем остаток в цикле.
 */
async function writeAll(conn: Deno.Conn, data: Uint8Array, onWrite?: (bytes: number) => void): Promise<void> {
  let off = 0;
  while (off < data.byteLength) {
    const n = await conn.write(data.subarray(off));
    if (n <= 0) throw new Error("write returned 0 bytes");
    off += n;
    onWrite?.(n);
  }
}

/**
 * Запись в сокет СТРОГО по порядку.
 *
 * Deno.connect().write() асинхронный. Если звать его без очереди, два подряд
 * сообщения из WebSocket могут записаться в цель в обратном порядке — для
 * MTProto (потоковый шифр) это мгновенная смерть канала, а для файла — битый
 * кусок. Поэтому каждая запись встаёт в хвост цепочки.
 */
function writeOrdered(link: Link, data: Uint8Array, onWrite?: (bytes: number) => void): Promise<void> {
  link.chain = link.chain.then(
    () => link.closed ? undefined : writeAll(link.conn, data, onWrite),
    () => undefined,
  );
  return link.chain;
}

function denoMeter(identity: ReturnType<typeof trafficIdentity>) {
  return createCumulativeMeter({
    physicalWS: false,
    identity,
    relay: Deno.env.get("METRICS_TOKEN") && Deno.env.get("METRICS_URL") ? "deno-reserve" : null,
    send: async (data: unknown) => {
      const response = await fetch(Deno.env.get("METRICS_URL")!, {
        method: "POST", headers: { authorization: "Bearer " + Deno.env.get("METRICS_TOKEN"), "content-type": "application/json" },
        body: JSON.stringify(data), signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) { await response.body?.cancel(); throw new Error("metrics rejected"); }
      return response.json();
    },
  });
}

function startBridge(
  ws: WebSocket,
  conn: Deno.Conn,
  dbg: boolean,
  quiet: boolean,
  meter: ReturnType<typeof createCumulativeMeter>,
) {
  const link: Link = { conn, closed: false, chain: Promise.resolve() };
  // Счётчики байт по направлениям. Печатаются при закрытии туннеля: если
  // клиент отдал миллион, а сюда пришло меньше — потеря на плече WS; если
  // сюда пришло всё, а обратно ушло меньше — потеря на плече к цели.
  const totals = { in: 0, out: 0, msgs: 0 };
  let queuedBytes = 0;
  const trace = (m: string) => {
    if (!dbg) return;
    try {
      ws.send(`dbg:${m}`);
    } catch { /* ok */ }
  };

  const closeAll = (reason: string) => {
    if (link.closed) return;
    link.closed = true;
    void meter.close();
    clearInterval(keepalive);
    console.log(`relay ${reason}: in=${totals.in} out=${totals.out}`);
    trace(`close: ${reason} in=${totals.in} out=${totals.out}`);
    try {
      conn.close();
    } catch { /* ok */ }
    try {
      ws.close(1000, reason.slice(0, 100));
    } catch { /* ok */ }
  };

  // Пустой бинарный кадр раз в 10 секунд: не даёт простаивающему туннелю
  // закрыться по таймауту. Текстом нельзя — он попал бы в поток байтов.
  const keepalive = setInterval(() => {
    if (link.closed) return;
    try {
      ws.send(new Uint8Array(0));
    } catch { /* ok */ }
  }, 10_000);

  ws.onmessage = (ev: MessageEvent) => {
    if (link.closed) return;
    const data = ev.data;
    let bytes: Uint8Array | null = null;
    if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
    else if (ArrayBuffer.isView(data)) {
      const v = data as ArrayBufferView;
      bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    } else if (typeof data === "string") {
      // Текстовый кадр от клиента — служебный, в цель его пускать нельзя.
      trace(`text from client: ${data.slice(0, 120)}`);
      return;
    }
    if (!bytes || bytes.byteLength === 0) return;
    queuedBytes += bytes.byteLength;
    if (queuedBytes > MAX_QUEUED_BYTES) {
      closeAll("upload queue full");
      return;
    }
    totals.in += bytes.byteLength;
    totals.msgs += 1;
    if (!quiet) {
      console.log(
        `relay msg #${totals.msgs} ${bytes.byteLength}б (in=${totals.in})`,
      );
    }
    trace(`client->target ${bytes.byteLength}б`);
    writeOrdered(link, bytes, meter.up).then(
      () => {
        queuedBytes -= bytes!.byteLength;
        trace(`target write ok ${bytes!.byteLength}б`);
      },
      (e) => {
        console.log(
          `relay target write FAIL: ${errInfo(e).name}: ${errInfo(e).message}`,
        );
        meter.error("writeError");
        trace(`target write FAIL: ${errInfo(e).message}`);
        closeAll("write failed");
      },
    );
  };
  ws.onclose = (e: CloseEvent) => {
    console.log(
      `relay ws closed: code=${e.code} reason=${
        JSON.stringify(e.reason)
      } msgs=${totals.msgs} in=${totals.in}`,
    );
    clearInterval(keepalive);
    closeAll("ws closed");
  };
  ws.onerror = (e: Event) => {
    const msg = (e as ErrorEvent).message ?? "";
    const err = errInfo((e as ErrorEvent).error);
    console.log(
      `relay ws error: msgs=${totals.msgs} in=${totals.in} out=${totals.out} msg=${
        JSON.stringify(msg)
      } err=${err.name}: ${err.message}`,
    );
    clearInterval(keepalive);
    closeAll("ws error");
  };

  (async () => {
    const buf = new Uint8Array(65_536);
    try {
      while (!link.closed) {
        const n = await conn.read(buf);
        if (n === null) break;
        if (n > 0) {
          totals.out += n;
          trace(`target->client ${n}б`);
          if (ws.bufferedAmount > MAX_QUEUED_BYTES) {
            closeAll("download queue full");
            return;
          }
          // Копия обязательна: буфер переиспользуется следующим чтением.
          ws.send(buf.slice(0, n));
          meter.down(n);
        }
      }
      trace("target eof");
      clearInterval(keepalive);
      closeAll("target eof");
    } catch (e) {
      clearInterval(keepalive);
      meter.error("readError");
      console.log(
        `relay read loop error: ${errInfo(e).name}: ${errInfo(e).message}`,
      );
      if (!quiet) {
        try {
          ws.send(JSON.stringify({
            relay: "error",
            stage: "read",
            error: errInfo(e),
          }));
        } catch { /* ok */ }
      }
      closeAll("read failed");
    }
  })();
}

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const q = url.searchParams;
  const dbg = q.get("dbg") === "1";
  const quiet = q.get("quiet") === "1";

  if (url.pathname === "/" || url.pathname === "/usage") {
    return new Response(USAGE, { status: 200 });
  }
  if (url.pathname !== "/relay" && url.pathname !== "/apiws") {
    return new Response("deno-relay: см. / для справки\n", { status: 404 });
  }

  /**
   * Два способа впустить клиента.
   *
   * Задан RELAY_TOKEN — нужен он же в `Authorization: Bearer`, как раньше.
   * Токена нет — впускаем по заголовку устройства `X-Unseen-Device`, который
   * приложение и так присылает (так же поступает воркер Cloudflare в режиме
   * modern). Это нужно своему узлу на VPS: свежие APK не носят общего пароля
   * (BUILT_IN_RELAY_TOKEN пуст), и без этой ветки такой узел отвечал бы 403
   * на каждый запрос приложения.
   */
  const expected = Deno.env.get("RELAY_TOKEN") || "";
  if (expected) {
    const bearer = /^Bearer\s+(.+)$/i.exec(
      req.headers.get("authorization") || "",
    );
    if (bearer?.[1] !== expected) {
      return json({ ok: false, error: "unauthorized" }, 401);
    }
  } else if (!(req.headers.get("x-unseen-device") || "").trim()) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  const dst = (q.get("dst") || q.get("host") || DEFAULT_DST).trim();
  const port = Number.parseInt(q.get("port") || String(DEFAULT_PORT), 10);
  const tlsRaw = (q.get("tls") || "").toLowerCase();
  const tls = tlsRaw === "1" || tlsRaw === "on" || tlsRaw === "true";

  if (!dst || !(port > 0 && port < 65_536)) {
    return json({ ok: false, error: "bad target", dst, port }, 400);
  }
  const host = dst.toLowerCase();
  if (port !== 443 && port !== 80) {
    return json({ ok: false, error: "target not allowed", dst: host }, 403);
  }
  // Заданный список — доверенное сужение: он же разрешает loopback, на
  // котором гоняется локальная регрессия (tools/check_deno_local.py).
  const listed = TARGETS.some((name) =>
    host === name || host.endsWith(`.${name}`)
  );
  const refused = TARGETS.length > 0 ? !listed : forbiddenTarget(host);
  if (refused) {
    return json(
      { ok: false, error: "target not allowed", dst: host },
      403,
    );
  }

  const upgrade = (req.headers.get("upgrade") || "").toLowerCase();
  if (upgrade !== "websocket") {
    // Сухой контроль: можно ли вообще открыть сокет к этой цели.
    const started = Date.now();
    try {
      const conn = await openTarget(dst, port, tls);
      const remote = conn.remoteAddr as
        | { hostname?: string; port?: number }
        | undefined;
      try {
        conn.close();
      } catch { /* ok */ }
      return json({
        ok: true,
        relay: "deno",
        target: `${dst}:${port}`,
        stage: "opened",
        remoteAddress: remote?.hostname
          ? `${remote.hostname}:${remote.port}`
          : null,
        ms: Date.now() - started,
      });
    } catch (e) {
      return json({
        ok: false,
        relay: "deno",
        target: `${dst}:${port}`,
        stage: "opened",
        error: errInfo(e),
        ms: Date.now() - started,
      }, 502);
    }
  }

  // Open before upgrading: the client's first TLS bytes must not arrive
  // while onmessage is still unset. Also fail before reporting WS success.
  const identity = trafficIdentity(req.headers, host);
  const meter = denoMeter(identity);
  const finishAttempt = meter.attempt();
  let conn: Deno.Conn;
  try {
    conn = await openTarget(dst, port, tls);
    finishAttempt();
  } catch (e) {
    finishAttempt(/timeout/i.test(String(e)) ? "timeout" : "connectError");
    void meter.close();
    return json({ ok: false, relay: "deno", error: errInfo(e) }, 502);
  }
  // Credentials were captured before upgradeWebSocket invalidates the request.
  let socket: WebSocket;
  let response: Response;
  try {
    ({ socket, response } = Deno.upgradeWebSocket(
      req,
      req.headers.get("sec-websocket-protocol")?.split(",").map((s) => s.trim())
          .includes("binary")
        ? { protocol: "binary" }
        : undefined,
    ));
  } catch (e) {
    void meter.close();
    conn.close();
    throw e;
  }

  meter.wsOpened();
  socket.onclose = () => { void meter.close(); };
  socket.onerror = () => { void meter.close(); };
  socket.onopen = () => {
    if (dbg) socket.send(`dbg:upgrade ${dst}:${port} tls=${tls}`);
    try {
      if (dbg) socket.send("dbg:tcp opened");
      startBridge(socket, conn, dbg, quiet, meter);
    } catch (e) {
      void meter.close();
      try {
        conn.close();
      } catch { /* ok */ }
      if (dbg) socket.send(`dbg:tcp open ERROR: ${errInfo(e).message}`);
      if (!quiet) {
        try {
          socket.send(JSON.stringify({
            relay: "error",
            stage: "opened",
            target: `${dst}:${port}`,
            error: errInfo(e),
          }));
        } catch { /* ok */ }
      }
      try {
        socket.close(1011, "target not opened");
      } catch { /* ok */ }
    }
  };

  return response;
}

// Один и тот же файл годится и для `deno run` на этой машине, и для
// `deno deploy`: порт берём из PORT (или 8899 по умолчанию).
if (import.meta.main) {
  const port = Number(Deno.env.get("PORT") || 8899);
  Deno.serve({
    port,
    onListen: ({ hostname, port: p }) => {
      console.log(`deno-relay слушает ${hostname}:${p}`);
    },
  }, handle);
}

export default handle;
