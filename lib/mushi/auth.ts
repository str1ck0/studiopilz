// Secret codes and login tokens. Codes are only ever kept hashed, with a pepper that isn't in
// the database: four digits are quick to guess from a hash, so the hash alone mustn't be enough.
// The pepper is the database's own access key, which Vercel adds with Upstash, so there's
// nothing to set up. Resetting that key in Upstash makes every code stop working.
// Tokens say "this browser typed NAME's code", for a while.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { upstashToken } from "./redis";
import { TOKEN_SECONDS } from "./rules";

function secret(): string {
  const value = upstashToken();
  if (value) return value;
  if (process.env.MUSHI_REDIS_URL) return "mushi-club-local-development"; // A Redis on this computer
  throw new Error("Mushi Club: connect Upstash Redis to the project");
}

function hmac(text: string): string {
  return createHmac("sha256", secret()).update(text).digest("base64url");
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** "salt:hash". The salt isn't tied to the name, so a reincarnation keeps the same code. */
export function hashPin(pin: string): string {
  const salt = randomBytes(12).toString("base64url");
  return `${salt}:${hmac(`pin:${salt}:${pin}`)}`;
}

export function pinMatches(stored: string, pin: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  return same(hash, hmac(`pin:${salt}:${pin}`));
}

export function makeToken(name: string, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + TOKEN_SECONDS;
  return `${name}.${expires}.${hmac(`token:${name}.${expires}`)}`;
}

/** The name a token was given for, or null if it's forged or has run out. */
export function tokenName(token: unknown, now = Date.now()): string | null {
  if (typeof token !== "string") return null;
  const [name, expires, signature] = token.split(".");
  if (!name || !expires || !signature) return null;
  if (Number(expires) * 1000 < now) return null;
  return same(signature, hmac(`token:${name}.${expires}`)) ? name : null;
}

export function isAdmin(header: string | null): boolean {
  const admin = process.env.MUSHI_ADMIN_SECRET ?? process.env.MUSHI_CLUB_ADMIN_SECRET;
  if (!admin || admin.length < 16 || !header) return false;
  return same(header, `Bearer ${admin}`);
}
