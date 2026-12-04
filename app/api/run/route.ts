import { NextResponse } from "next/server";
import { rpc } from "@/lib/backend";

function bad(msg: string) {
  return NextResponse.json({ error: msg }, { status: 400 });
}

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return bad("Please send JSON.");
  }
  const player = typeof b.player === "string" ? b.player.trim() : "";
  if (player.length < 1 || player.length > 24) return bad("player must be 1 to 24 characters.");
  let team: string | null = null;
  if (b.team !== undefined && b.team !== null && b.team !== "") {
    if (typeof b.team !== "string" || b.team.trim().length > 24) return bad("team must be at most 24 characters.");
    team = b.team.trim() || null;
  }
  const seconds = Number(b.seconds);
  const correct = Number(b.correct);
  const total = Number(b.total);
  if (typeof b.seconds !== "number" || !Number.isFinite(seconds) || seconds < 0 || seconds > 600)
    return bad("seconds must be between 0 and 600.");
  if (typeof b.correct !== "number" || !Number.isInteger(correct) || correct < 0 || correct > 20)
    return bad("correct must be a whole number from 0 to 20.");
  if (typeof b.total !== "number" || !Number.isInteger(total) || total < 1 || total > 20)
    return bad("total must be a whole number from 1 to 20.");
  if (typeof b.trap !== "boolean") return bad("trap must be true or false.");

  const r = await rpc("record_run", {
    p_player: player,
    p_team: team,
    p_seconds: seconds,
    p_correct: correct,
    p_total: total,
    p_trap: b.trap,
  });
  if (!r.ok) return r.response;
  return NextResponse.json(r.data);
}
