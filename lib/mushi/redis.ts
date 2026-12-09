// The Mushi Club's database: Upstash Redis on Vercel, spoken to over its REST API, so it needs no
// package. For local development, MUSHI_REDIS_URL=redis://localhost:6379 talks to a plain Redis
// instead. Either way every command is an array, and the answers are the same.
import net from "node:net";

export type Arg = string | number;
export type Reply = string | number | null | Reply[];

export interface Redis {
  cmd(...args: Arg[]): Promise<Reply>;
}

class UpstashRest implements Redis {
  constructor(private url: string, private token: string) {}

  async cmd(...args: Arg[]): Promise<Reply> {
    const response = await fetch(this.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args.map(String)),
      cache: "no-store",
    });
    const body = (await response.json()) as { result?: Reply; error?: string };
    if (body.error !== undefined) throw new Error(`Redis ${args[0]}: ${body.error}`);
    return body.result ?? null;
  }
}

// RESP, Redis's own protocol: just enough of it for development, one connection per command.
function encode(args: Arg[]): Buffer {
  const parts = args.map((arg) => Buffer.from(String(arg)));
  return Buffer.concat([
    Buffer.from(`*${parts.length}\r\n`),
    ...parts.flatMap((part) => [Buffer.from(`$${part.length}\r\n`), part, Buffer.from("\r\n")]),
  ]);
}

// A whole reply from the start of `buf`, and where it ends, or null while more is to come.
function parse(buf: Buffer, at = 0): [Reply, number] | null {
  const lineEnd = buf.indexOf("\r\n", at);
  if (lineEnd < 0) return null;
  const type = String.fromCharCode(buf[at]);
  const line = buf.toString("utf8", at + 1, lineEnd);
  const next = lineEnd + 2;
  if (type === "+") return [line, next];
  if (type === "-") throw new Error(`Redis: ${line}`);
  if (type === ":") return [Number(line), next];
  if (type === "$") {
    const length = Number(line);
    if (length < 0) return [null, next];
    if (buf.length < next + length + 2) return null;
    return [buf.toString("utf8", next, next + length), next + length + 2];
  }
  if (type === "*") {
    const count = Number(line);
    if (count < 0) return [null, next];
    const items: Reply[] = [];
    let pos = next;
    for (let i = 0; i < count; i++) {
      const item = parse(buf, pos);
      if (!item) return null;
      items.push(item[0]);
      pos = item[1];
    }
    return [items, pos];
  }
  throw new Error(`Redis: unexpected reply ${type}`);
}

class PlainRedis implements Redis {
  private host: string;
  private port: number;

  constructor(url: string) {
    const parsed = new URL(url);
    this.host = parsed.hostname;
    this.port = Number(parsed.port || 6379);
  }

  cmd(...args: Arg[]): Promise<Reply> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection(this.port, this.host);
      let buf = Buffer.alloc(0);
      socket.on("data", (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        try {
          const reply = parse(buf);
          if (reply) {
            socket.end();
            resolve(reply[0]);
          }
        } catch (error) {
          socket.destroy();
          reject(error);
        }
      });
      socket.on("error", reject);
      socket.write(encode(args));
    });
  }
}

let redis: Redis | null = null;

/** An Upstash variable, by its plain name or with a prefix: Vercel's Upstash integration names them
 *  KV_REST_API_*, or MUSHI_CLUB_KV_REST_API_* with a custom prefix; Upstash's own console,
 *  UPSTASH_REDIS_REST_*. */
function upstashVariable(...names: string[]): string | undefined {
  for (const name of names) if (process.env[name]) return process.env[name];
  for (const name of names) {
    const key = Object.keys(process.env).sort().find((k) => k.endsWith(`_${name}`) && process.env[k]);
    if (key) return process.env[key];
  }
  return undefined;
}

export function upstashToken(): string | undefined {
  return upstashVariable("KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN");
}

export function getRedis(): Redis {
  if (redis) return redis;
  const local = process.env.MUSHI_REDIS_URL;
  const url = upstashVariable("KV_REST_API_URL", "UPSTASH_REDIS_REST_URL");
  const token = upstashToken();
  if (local) redis = new PlainRedis(local);
  else if (url && token) redis = new UpstashRest(url, token);
  else throw new Error("Mushi Club: no database. Add Upstash Redis to the project, or set MUSHI_REDIS_URL");
  return redis;
}
