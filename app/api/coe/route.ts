import { NextResponse } from "next/server";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";

type Step = { t: number; step: string; ok: boolean };

const SYSTEM = `You write a short, blameless, kind Amazon-style Correction of Error (COE) for a practice drill in which a player responded to a leaked AWS access key.
Use these sections, each with a simple plain-text heading on its own line: Summary, Impact, Timeline, What went well, What to improve, Action items.
Impact: say clearly this was a practice drill and there was no real impact.
Timeline: list the player's steps in order with the seconds elapsed, based only on the steps given.
Action items must include: use short-lived credentials via IAM Identity Center or IAM roles; keep GitHub push protection on; practise this drill once a quarter.
Steps with ok false were mistakes (for example a trap card); describe them kindly as something to improve, never as a good step. Address the player by the name given. Use the seconds field as the total time.
Rules: plain text only, no markdown symbols, no emojis, no em dashes, under 220 words, blameless and encouraging toward the player, and never blame AWS (AWS steps in within seconds to help).`;

function clean(s: string, max: number) {
  return s.replace(/[–—]/g, "-").replace(/[\r\n]+/g, " ").trim().slice(0, max);
}

function fallback(player: string, steps: Step[], seconds: number, trap: boolean) {
  const good = steps.filter((s) => s.ok);
  const missed = steps.filter((s) => !s.ok);
  const lines = [
    "Summary",
    `${player} ran the leaked access key drill and finished in ${seconds} seconds with ${good.length} of ${steps.length} steps on track.`,
    "",
    "Impact",
    "This was a practice drill. There was no real impact.",
    "",
    "Timeline",
    ...(steps.length
      ? steps.map((s) => `${s.t}s: ${s.step}${s.ok ? "" : " (to revisit)"}`)
      : ["No steps were recorded."]),
    "",
    "What went well",
    good.length
      ? `Quick, calm action on: ${good.slice(0, 3).map((s) => s.step).join("; ")}.`
      : "The drill was started and completed, which is the most important habit.",
    "",
    "What to improve",
    missed.length
      ? `Review the order of: ${missed.slice(0, 3).map((s) => s.step).join("; ")}.`
      : trap
        ? "Skip the tempting shortcut next time and follow the lockdown order."
        : "Keep the same order and aim for a faster time next run.",
    ...(trap && missed.length ? ["Skip the tempting shortcut next time and follow the lockdown order."] : []),
    "",
    "Action items",
    "1. Use short-lived credentials via IAM Identity Center or IAM roles.",
    "2. Keep GitHub push protection on.",
    "3. Practise this drill once a quarter.",
  ];
  return lines.join("\n");
}

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Please send JSON." }, { status: 400 });
  }
  const player = typeof b.player === "string" ? clean(b.player, 24) : "";
  if (!player) return NextResponse.json({ error: "player must be 1 to 24 characters." }, { status: 400 });
  const seconds = Number(b.seconds);
  if (typeof b.seconds !== "number" || !Number.isFinite(seconds) || seconds < 0 || seconds > 600)
    return NextResponse.json({ error: "seconds must be between 0 and 600." }, { status: 400 });
  if (!Array.isArray(b.timeline) || b.timeline.length > 20)
    return NextResponse.json({ error: "timeline must be a list of at most 20 steps." }, { status: 400 });
  const steps: Step[] = [];
  for (const item of b.timeline as unknown[]) {
    const it = (item ?? {}) as Record<string, unknown>;
    const t = Number(it.t);
    if (typeof it.step !== "string" || !Number.isFinite(t) || t < 0 || t > 600)
      return NextResponse.json({ error: "each step needs t (0 to 600) and step text." }, { status: 400 });
    steps.push({ t: Math.round(t * 10) / 10, step: clean(it.step, 120), ok: it.ok === true });
  }
  const trap = b.trap === true;
  const secs = Math.round(seconds * 10) / 10;

  const modelId = process.env.BEDROCK_MODEL_ID || "us.anthropic.claude-haiku-4-5-20251001-v1:0";
  const userText = [
    `Player: ${player}`,
    `Total time: ${secs} seconds`,
    `Took the tempting trap shortcut: ${trap ? "yes" : "no"}`,
    "Steps (seconds, step, on track):",
    ...(steps.length ? steps.map((s) => `${s.t}s | ${s.step} | ${s.ok ? "on track" : "to revisit"}`) : ["none recorded"]),
  ].join("\n");

  try {
    const client = new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION || "us-west-2" });
    const out = await client.send(
      new ConverseCommand({
        modelId,
        system: [{ text: SYSTEM }],
        messages: [{ role: "user", content: [{ text: userText }] }],
        inferenceConfig: { maxTokens: 600, temperature: 0.3 },
      }),
    );
    const text = (out.output?.message?.content ?? [])
      .map((c) => ("text" in c && typeof c.text === "string" ? c.text : ""))
      .join("")
      .replace(/[–—]/g, "-")
      .trim();
    if (!text) throw new Error("empty");
    return NextResponse.json({ source: "bedrock", model: modelId, text });
  } catch {
    return NextResponse.json({ source: "fallback", text: fallback(player, steps, secs, trap) });
  }
}
