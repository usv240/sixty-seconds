import { NextResponse, connection } from "next/server";
import { rpc } from "@/lib/backend";

export async function GET(req: Request) {
  await connection();
  const raw = new URL(req.url).searchParams.get("team");
  const team = raw && raw.trim() ? raw.trim().slice(0, 24) : null;
  const r = await rpc("room_board", { p_team: team });
  if (!r.ok) return r.response;
  return NextResponse.json(r.data, { headers: { "cache-control": "no-store" } });
}
