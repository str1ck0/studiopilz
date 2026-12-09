// The Mushi Club's server, for the game at /mushi-club (public/mushi-club, built from the
// mushi-club repo). The game decides almost everything itself, as at the festival; this keeps the
// club in one place and checks what a browser mustn't decide: codes, tokens and names.
import { NextResponse, type NextRequest } from "next/server";
import { isAdmin, tokenName } from "@/lib/mushi/auth";
import { isGame, isName, isPin, messageText, petData } from "@/lib/mushi/rules";
import * as store from "@/lib/mushi/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

type Body = Record<string, unknown>;
type Params = { params: Promise<{ action: string }> };

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const bad = (reason: string) => json({ ok: false, error: reason }, 400);

function ip(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

function named(token: unknown): string {
  const name = tokenName(token);
  if (!name) throw new store.Refused("logged out", 401);
  return name;
}

async function act(action: string, body: Body, request: NextRequest): Promise<unknown> {
  switch (action) {
    case "login": {
      if (!isName(body.name) || !isPin(body.pin)) return null;
      return store.login(body.name, body.pin, ip(request));
    }
    case "claim": {
      if (!isName(body.name) || !isPin(body.pin)) return null;
      return store.claim(body.name, body.pin);
    }
    case "hatch": {
      const data = petData(body.data);
      if (!isName(body.name) || !isPin(body.pin) || !data) return null;
      return store.hatch(body.name, body.pin, data, ip(request));
    }
    case "save": {
      const pets = Array.isArray(body.pets) ? body.pets.slice(0, 4) : [];
      const valid = pets.flatMap((pet) => {
        const data = petData(pet?.data);
        return data ? [{ token: pet.token, data }] : [];
      });
      const read = body.read && typeof body.read === "object" ? (body.read as Body) : {};
      return store.save(valid, read);
    }
    case "mail": {
      const text = messageText(body.text);
      if (!isName(body.to) || !text) return null;
      return store.send(named(body.token), body.to, text);
    }
    case "score": {
      const points = Number(body.score);
      if (!isGame(body.game) || !Number.isInteger(points) || points <= 0 || points > 1e9) return null;
      return store.score(body.game, named(body.token), points);
    }
    case "reincarnate": {
      const data = petData(body.data);
      if (!isName(body.name) || !data) return null;
      return store.reincarnate(named(body.token), body.name, data);
    }
    case "family": {
      const tokens = Array.isArray(body.tokens) ? body.tokens : [];
      const data = body.data as { parents?: unknown[]; child?: unknown } | undefined;
      const parentData = (data?.parents ?? []).map(petData);
      const childData = petData(data?.child);
      if (tokens.length !== 2 || !isName(body.family) || !isName(body.child) || !isPin(body.code)) return null;
      if (!parentData[0] || !parentData[1] || !childData) return null;
      const parents: [string, string] = [named(tokens[0]), named(tokens[1])];
      if (parents[0] === parents[1]) return null;
      return store.foundFamily(parents, body.family, body.child,
        { parents: [parentData[0], parentData[1]], child: childData }, body.code);
    }
    case "admin": {
      if (!isAdmin(request.headers.get("authorization"))) throw new store.Refused("not allowed", 403);
      if (body.op === "import") return store.importSave(body.save as never, body.replace === true);
      if (body.op === "export") return store.exportClub();
      if (body.op === "clear-code" && isName(body.name)) return store.clearCode(body.name);
      return null;
    }
  }
  throw new store.Refused("no such thing", 404);
}

export async function GET(_request: NextRequest, { params }: Params) {
  const { action } = await params;
  if (action !== "club") return json({ ok: false, error: "no such thing" }, 404);
  try {
    return json(await store.club());
  } catch (error) {
    console.error("mushi club:", error);
    return json({ ok: false, error: "unavailable" }, 503);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const { action } = await params;
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return bad("not json");
  }
  try {
    const result = await act(action, body ?? {}, request);
    return result === null ? bad("bad request") : json(result);
  } catch (error) {
    if (error instanceof store.Refused) return json({ ok: false, error: error.reason }, error.status);
    console.error(`mushi ${action}:`, error);
    return json({ ok: false, error: "unavailable" }, 503);
  }
}
