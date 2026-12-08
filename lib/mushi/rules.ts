// The game's own rules (mushi-club's config.py), checked again here, where nobody can change them.
export const PIN_LENGTH = 4;
export const PIN_MAX_TRIES = 3; // Wrong codes in a row before that mushi's login locks
export const PIN_LOCK_SECONDS = 30; // The first lock. Each one after it is twice as long...
export const PIN_LOCK_MAX_SECONDS = 24 * 3600; // ...up to a day, so nobody can try all 10,000 codes
export const IP_FAILS_PER_HOUR = 60; // Wrong codes from one address, across every name
export const HATCHES_PER_HOUR = 20; // New mushis from one address
export const MAX_NAME_LENGTH = 8;
export const MESSAGE_MAX_LENGTH = 60;
export const INBOX_SIZE = 20;
export const SCORE_LIST_SIZE = 5;
export const TOKEN_SECONDS = 24 * 3600;
export const PET_MAX_BYTES = 64 * 1024; // A festival mushi is about 1 KB

const NAME = new RegExp(`^[A-Z]{1,${MAX_NAME_LENGTH}}$`);
const PIN = new RegExp(`^[0-9]{${PIN_LENGTH}}$`);
const GAME = /^[A-Z0-9 ]{1,16}$/;

export const isName = (value: unknown): value is string => typeof value === "string" && NAME.test(value);
export const isPin = (value: unknown): value is string => typeof value === "string" && PIN.test(value);
export const isGame = (value: unknown): value is string => typeof value === "string" && GAME.test(value);

/** A pet's saved state as the game sent it, without any code in it, or null if it won't do. */
export function petData(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = { ...(value as Record<string, unknown>) };
  delete data.pin;
  return JSON.stringify(data).length <= PET_MAX_BYTES ? data : null;
}

/** A message as it may be sent: no control characters, no longer than a phone screen's worth. */
export function messageText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return text && Array.from(text).length <= MESSAGE_MAX_LENGTH ? text : null;
}
