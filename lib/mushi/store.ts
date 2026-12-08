// The online Mushi Club: every mushi, its secret code, its mail, the families, the fallen names and
// the high scores, in Redis. Anything that must happen all at once, like taking a name, is a Lua
// script, which Redis runs with nobody else in between.
//
//   mushi:pets       hash  NAME -> {"data": the game's save of it, "saved_at": ms, "awake": bool}
//   mushi:pins       hash  NAME -> "salt:hash" of its code
//   mushi:families   hash  FAMILY -> {"parents": [two names], "child": NAME}
//   mushi:fallen     set   names of those who reincarnated; nobody gets them again
//   mushi:scores     hash  GAME -> [{"name", "score"}], best first
//   mushi:mail:NAME  list  {"id", "from", "text"}, newest first;  mushi:read:NAME  set of read ids
//
// A festival mushi arrives asleep ("awake": false): frozen exactly as it was until its owner first
// logs in online. From then on the game lives it at the online pace.
import { hashPin, makeToken, pinMatches, tokenName } from "./auth";
import { getRedis, type Arg, type Reply } from "./redis";
import {
  HATCHES_PER_HOUR, INBOX_SIZE, IP_FAILS_PER_HOUR, PIN_LOCK_MAX_SECONDS, PIN_LOCK_SECONDS,
  PIN_MAX_TRIES, SCORE_LIST_SIZE,
} from "./rules";

const PETS = "mushi:pets";
const PINS = "mushi:pins";
const FAMILIES = "mushi:families";
const FALLEN = "mushi:fallen";
const SCORES = "mushi:scores";
const NEXT_ID = "mushi:nextid";
const mailKey = (name: string) => `mushi:mail:${name}`;
const readKey = (name: string) => `mushi:read:${name}`;

type Data = Record<string, unknown>;
export type PetRecord = { data: Data; saved_at: number; awake: boolean };
export type Message = { id: number; from: string; text: string; read: boolean };

export class Refused extends Error {
  constructor(public reason: string, public status = 409) {
    super(reason);
  }
}

const cmd = (...args: Arg[]) => getRedis().cmd(...args);

function pairs(reply: Reply): [string, string][] {
  const flat = (reply as string[] | null) ?? [];
  const out: [string, string][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
}

function parseJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

const record = (data: Data, now: number, awake = true): string => JSON.stringify({ data, saved_at: now, awake });

// --- Lua -----------------------------------------------------------------------------------------

// KEYS: pets, families, fallen. A name is taken by a mushi, a family, or someone who moved on.
const TAKEN = `
local function taken(name)
  return redis.call('HEXISTS', KEYS[1], name) == 1 or redis.call('HEXISTS', KEYS[2], name) == 1
    or redis.call('SISMEMBER', KEYS[3], name) == 1
end
local function family_of(rec)
  local f = cjson.decode(rec).data.family
  if f == nil or f == cjson.null or f == '' then return nil end
  return f
end
`;

const HATCH = TAKEN + `
if taken(ARGV[1]) then return 'taken' end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
redis.call('HSET', KEYS[4], ARGV[1], ARGV[3])
return 'ok'`;

// KEYS: pets, families, fallen, pins, mail old, mail new, read old, read new. ARGV: old, new, record.
// Whether it died is the game's to say: life is lived in the browser, and the server only hears at the
// next save. The token says it's the visitor's own.
const REINCARNATE = TAKEN + `
local old = redis.call('HGET', KEYS[1], ARGV[1])
if not old then return 'gone' end
if taken(ARGV[2]) then return 'taken' end
redis.call('HDEL', KEYS[1], ARGV[1])
redis.call('HSET', KEYS[1], ARGV[2], ARGV[3])
local pin = redis.call('HGET', KEYS[4], ARGV[1])
if pin then
  redis.call('HSET', KEYS[4], ARGV[2], pin)
  redis.call('HDEL', KEYS[4], ARGV[1])
end
redis.call('SADD', KEYS[3], ARGV[1])
local family = family_of(old)
if family then
  local f = redis.call('HGET', KEYS[2], family)
  if f then
    local fd = cjson.decode(f)
    fd.child = ARGV[2]
    redis.call('HSET', KEYS[2], family, cjson.encode(fd))
  end
end
if redis.call('EXISTS', KEYS[5]) == 1 then redis.call('RENAME', KEYS[5], KEYS[6]) end
if redis.call('EXISTS', KEYS[7]) == 1 then redis.call('RENAME', KEYS[7], KEYS[8]) end
return 'ok'`;

// KEYS: pets, families, fallen, pins. ARGV: a, b, family, child, record a, record b, record child, pin
const FAMILY = TAKEN + `
for i = 1, 2 do
  local rec = redis.call('HGET', KEYS[1], ARGV[i])
  if not rec then return 'gone' end
  if family_of(rec) then return 'has family' end
end
if taken(ARGV[3]) or taken(ARGV[4]) or ARGV[3] == ARGV[4] then return 'taken' end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[5], ARGV[2], ARGV[6], ARGV[4], ARGV[7])
redis.call('HSET', KEYS[4], ARGV[4], ARGV[8])
redis.call('HSET', KEYS[2], ARGV[3], cjson.encode({parents = {ARGV[1], ARGV[2]}, child = ARGV[4]}))
return 'ok'`;

// Like the game's ScoreBoard.add: a new score goes after any equal one. ARGV: game, name, score, size
const SCORE = `
local raw = redis.call('HGET', KEYS[1], ARGV[1])
local list = raw and cjson.decode(raw) or {}
local score, size = tonumber(ARGV[3]), tonumber(ARGV[4])
local place = 1
while place <= #list and list[place].score >= score do place = place + 1 end
if place > size then return 0 end
table.insert(list, place, {name = ARGV[2], score = score})
while #list > size do table.remove(list) end
redis.call('HSET', KEYS[1], ARGV[1], cjson.encode(list))
return place`;

const evalScript = (script: string, keys: string[], args: Arg[]) => cmd("EVAL", script, keys.length, ...keys, ...args);

// --- Reading -------------------------------------------------------------------------------------

/** Everything every browser may see: no codes and no mail. */
export async function club(now = Date.now()) {
  const [pets, pinNames, families, fallen, scores] = await Promise.all([
    cmd("HGETALL", PETS), cmd("HKEYS", PINS), cmd("HGETALL", FAMILIES), cmd("SMEMBERS", FALLEN), cmd("HGETALL", SCORES),
  ]);
  const hasPin = new Set((pinNames as string[] | null) ?? []);
  return {
    now,
    pets: Object.fromEntries(pairs(pets).map(([name, rec]) => [name, { ...parseJson(rec, {}), has_pin: hasPin.has(name) }])),
    families: Object.fromEntries(pairs(families).map(([name, f]) => [name, parseJson(f, {})])),
    fallen: (fallen as string[] | null) ?? [],
    scores: Object.fromEntries(pairs(scores).map(([game, list]) => [game, parseJson(list, [])])),
  };
}

export async function inbox(name: string): Promise<Message[]> {
  const [raw, read] = await Promise.all([cmd("LRANGE", mailKey(name), 0, INBOX_SIZE - 1), cmd("SMEMBERS", readKey(name))]);
  const readIds = new Set(((read as string[] | null) ?? []).map(Number));
  return ((raw as string[] | null) ?? []).map((text) => {
    const message = parseJson(text, { id: 0, from: "", text: "" }) as Omit<Message, "read">;
    return { ...message, read: readIds.has(message.id) };
  });
}

async function getPet(name: string): Promise<PetRecord | null> {
  const raw = (await cmd("HGET", PETS, name)) as string | null;
  return raw ? parseJson<PetRecord | null>(raw, null) : null;
}

/** On its first online login a festival mushi wakes, and life goes on for it from now. */
async function wake(name: string, now: number): Promise<PetRecord> {
  const pet = await getPet(name);
  if (!pet) throw new Refused("gone", 404);
  if (!pet.awake) {
    pet.awake = true;
    pet.saved_at = now;
    await cmd("HSET", PETS, name, JSON.stringify(pet));
  }
  return pet;
}

async function welcome(name: string, now: number) {
  const pet = await wake(name, now);
  return { ok: true, token: makeToken(name, now), pet, mail: await inbox(name), now };
}

// --- Logging in ----------------------------------------------------------------------------------

async function lockedFor(name: string, now: number): Promise<number> {
  const until = Number((await cmd("GET", `mushi:until:${name}`)) ?? 0);
  return Math.max(0, (until - now) / 1000);
}

async function countFailure(name: string, ip: string, now: number): Promise<number> {
  await cmd("SET", `mushi:ipfails:${ip}`, 0, "EX", 3600, "NX");
  await cmd("INCR", `mushi:ipfails:${ip}`);
  const fails = Number(await cmd("INCR", `mushi:fails:${name}`));
  await cmd("EXPIRE", `mushi:fails:${name}`, 3600);
  if (fails < PIN_MAX_TRIES) return 0;
  await cmd("DEL", `mushi:fails:${name}`);
  const lockouts = Number(await cmd("INCR", `mushi:lockouts:${name}`));
  await cmd("EXPIRE", `mushi:lockouts:${name}`, 7 * 24 * 3600);
  const seconds = Math.min(PIN_LOCK_SECONDS * 2 ** (lockouts - 1), PIN_LOCK_MAX_SECONDS);
  await cmd("SET", `mushi:until:${name}`, now + seconds * 1000, "PX", seconds * 1000);
  return seconds;
}

export async function login(name: string, pin: string, ip: string, now = Date.now()) {
  const locked = await lockedFor(name, now);
  if (locked > 0) return { ok: false, locked_for: locked };
  if (Number((await cmd("GET", `mushi:ipfails:${ip}`)) ?? 0) >= IP_FAILS_PER_HOUR) {
    return { ok: false, locked_for: PIN_LOCK_SECONDS };
  }
  const stored = (await cmd("HGET", PINS, name)) as string | null;
  if (!stored) throw new Refused((await getPet(name)) ? "no code" : "gone", 404);
  if (!pinMatches(stored, pin)) return { ok: false, locked_for: await countFailure(name, ip, now) };
  await cmd("DEL", `mushi:fails:${name}`, `mushi:lockouts:${name}`);
  return welcome(name, now);
}

/** A mushi with no code (its code was cleared by staff) gets one: whoever chooses it first. */
export async function claim(name: string, pin: string, now = Date.now()) {
  if (!(await getPet(name))) throw new Refused("gone", 404);
  if (Number(await cmd("HSETNX", PINS, name, hashPin(pin))) !== 1) throw new Refused("has code");
  return welcome(name, now);
}

// --- Changing the club ---------------------------------------------------------------------------

export async function hatch(name: string, pin: string, data: Data, ip: string, now = Date.now()) {
  const key = `mushi:iphatch:${ip}`;
  await cmd("SET", key, 0, "EX", 3600, "NX");
  if (Number(await cmd("INCR", key)) > HATCHES_PER_HOUR) throw new Refused("too many", 429);
  const result = await evalScript(HATCH, [PETS, FAMILIES, FALLEN, PINS], [name, record(data, now), hashPin(pin)]);
  if (result !== "ok") throw new Refused(String(result));
  return { ok: true, token: makeToken(name, now), now };
}

/** Each pet is saved only with a token for it. Returns every saved one's mail, and whose token ran out. */
export async function save(pets: { token: unknown; data: Data }[], read: Record<string, unknown>, now = Date.now()) {
  const inboxes: Record<string, Message[]> = {};
  const expired: string[] = [];
  for (const { token, data } of pets) {
    const name = tokenName(token, now);
    if (!name) {
      if (typeof token === "string") expired.push(token.split(".")[0]);
      continue;
    }
    if (Number(await cmd("HEXISTS", PETS, name)) !== 1) continue; // It moved on since, in another tab
    await cmd("HSET", PETS, name, record(data, now));
    const ids = Array.isArray(read[name]) ? (read[name] as unknown[]).filter(Number.isInteger) : [];
    if (ids.length) await cmd("SADD", readKey(name), ...(ids as number[]));
    inboxes[name] = await inbox(name);
  }
  return { ok: true, inboxes, expired, now };
}

/** A message to a mushi, or to a family, which means its child. */
export async function send(from: string, to: string, text: string) {
  const family = (await cmd("HGET", FAMILIES, to)) as string | null;
  const name = family ? (parseJson(family, { child: "" }) as { child: string }).child : to;
  if (Number(await cmd("SISMEMBER", FALLEN, name)) === 1) throw new Refused("at rest");
  const pet = await getPet(name);
  if (!pet) throw new Refused("gone", 404);
  if (pet.data.state === "dead") throw new Refused("at rest");
  const id = Number(await cmd("INCR", NEXT_ID));
  await cmd("LPUSH", mailKey(name), JSON.stringify({ id, from, text }));
  await cmd("LTRIM", mailKey(name), 0, INBOX_SIZE - 1);
  return { ok: true, to: name };
}

export async function score(game: string, name: string, points: number) {
  const place = Number(await evalScript(SCORE, [SCORES], [game, name, points, SCORE_LIST_SIZE]));
  const list = parseJson((await cmd("HGET", SCORES, game)) as string, []);
  return { ok: true, place: place || null, list };
}

export async function reincarnate(old: string, name: string, data: Data, now = Date.now()) {
  const result = await evalScript(
    REINCARNATE,
    [PETS, FAMILIES, FALLEN, PINS, mailKey(old), mailKey(name), readKey(old), readKey(name)],
    [old, name, record(data, now)],
  );
  if (result !== "ok") throw new Refused(String(result));
  return { ok: true, token: makeToken(name, now), now };
}

export async function foundFamily(
  parents: [string, string], family: string, child: string,
  data: { parents: [Data, Data]; child: Data }, code: string, now = Date.now(),
) {
  const result = await evalScript(FAMILY, [PETS, FAMILIES, FALLEN, PINS], [
    parents[0], parents[1], family, child,
    record(data.parents[0], now), record(data.parents[1], now), record(data.child, now), hashPin(code),
  ]);
  if (result !== "ok") throw new Refused(String(result));
  return { ok: true, token: makeToken(child, now), now };
}

// --- Looking after it (MUSHI_ADMIN_SECRET) -------------------------------------------------------

async function keys(pattern: string): Promise<string[]> {
  const found: string[] = [];
  let cursor = "0";
  do {
    const [next, batch] = (await cmd("SCAN", cursor, "MATCH", pattern, "COUNT", 500)) as [string, string[]];
    found.push(...batch);
    cursor = String(next);
  } while (cursor !== "0");
  return found;
}

type Save = {
  saved_at?: number;
  pets: Record<string, Data & { pin?: string }>;
  mail?: Record<string, { from: string; text: string; read: boolean }[]>;
  fallen?: string[];
  families?: Record<string, { parents: string[]; child: string }>;
  scores?: Record<string, { name: string; score: number }[]>;
};

/** The festival's save.json, as it was: every mushi asleep until its owner comes back for it. */
export async function importSave(saveFile: Save, replace: boolean) {
  if (!saveFile || typeof saveFile.pets !== "object") throw new Refused("not a save", 400);
  const existing = await keys("mushi:*");
  if (existing.length && !replace) throw new Refused("the club isn't empty; send replace to overwrite it");
  for (let i = 0; i < existing.length; i += 100) await cmd("DEL", ...existing.slice(i, i + 100));
  const savedAt = Math.round((saveFile.saved_at ?? Date.now() / 1000) * 1000);
  const petArgs: Arg[] = [];
  const pinArgs: Arg[] = [];
  for (const [name, { pin, ...data }] of Object.entries(saveFile.pets)) {
    petArgs.push(name, record(data, savedAt, false));
    if (pin) pinArgs.push(name, hashPin(String(pin)));
  }
  if (petArgs.length) await cmd("HSET", PETS, ...petArgs);
  if (pinArgs.length) await cmd("HSET", PINS, ...pinArgs);
  const families = Object.entries(saveFile.families ?? {}).flatMap(([name, f]) => [name, JSON.stringify(f)]);
  if (families.length) await cmd("HSET", FAMILIES, ...families);
  if (saveFile.fallen?.length) await cmd("SADD", FALLEN, ...saveFile.fallen);
  const scores = Object.entries(saveFile.scores ?? {}).flatMap(([game, list]) => [game, JSON.stringify(list)]);
  if (scores.length) await cmd("HSET", SCORES, ...scores);
  let messages = 0;
  for (const [name, box] of Object.entries(saveFile.mail ?? {})) {
    if (!box.length) continue;
    const last = Number(await cmd("INCRBY", NEXT_ID, box.length));
    const withIds = box.map((m, i) => ({ id: last - box.length + 1 + i, from: m.from, text: m.text, read: m.read }));
    await cmd("RPUSH", mailKey(name), ...withIds.map(({ id, from, text }) => JSON.stringify({ id, from, text })));
    const read = withIds.filter((m) => m.read).map((m) => m.id);
    if (read.length) await cmd("SADD", readKey(name), ...read);
    messages += box.length;
  }
  return { ok: true, pets: petArgs.length / 2, codes: pinArgs.length / 2, messages };
}

/** Everything, mail included and codes left out, in the shape of the game's save. For backups. */
export async function exportClub() {
  const { pets, families, fallen, scores, now } = await club();
  const mail: Record<string, Message[]> = {};
  for (const name of Object.keys(pets)) {
    const box = await inbox(name);
    if (box.length) mail[name] = box;
  }
  return { saved_at: now / 1000, pets, families, fallen, scores, mail };
}

/** For a visitor who forgot their code: the next login chooses a new one. */
export async function clearCode(name: string) {
  await cmd("HDEL", PINS, name);
  await cmd("DEL", `mushi:until:${name}`, `mushi:fails:${name}`, `mushi:lockouts:${name}`);
  return { ok: true };
}
