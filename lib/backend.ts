import { NextResponse } from "next/server";

export type RpcResult =
  | { ok: true; data: unknown }
  | { ok: false; response: NextResponse };

export async function rpc(fn: string, body: Record<string, unknown>): Promise<RpcResult> {
  const base = process.env.AMPLIFY_BACKEND_URL;
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!base || !key) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "The scoreboard is warming up. Please try again in a moment." },
        { status: 503 },
      ),
    };
  }
  try {
    const res = await fetch(`${base.replace(/\/+$/, "")}/rest/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "The scoreboard could not save that just now. Please try again.", detail: data },
          { status: 502 },
        ),
      };
    }
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "The scoreboard is not reachable right now. Please try again." },
        { status: 503 },
      ),
    };
  }
}
