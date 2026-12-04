import { NextResponse } from "next/server";
import { IAMClient, SimulateCustomPolicyCommand } from "@aws-sdk/client-iam";
import quarantine from "@/data/quarantine-policy.json";

// Live referee: asks the AWS IAM policy simulator whether a leaked key that carries
// AWS's real AWSCompromisedKeyQuarantineV3 policy may perform an action.
// Allow-all stands in for the key's normal permissions; quarantine is layered on top.
const ALLOW_ALL = JSON.stringify({
  Version: "2012-10-17",
  Statement: [{ Effect: "Allow", Action: "*", Resource: "*" }],
});
const QUARANTINE = JSON.stringify(quarantine);
const iam = new IAMClient({ region: "us-east-1" });
const ACTION = /^[a-z0-9-]{2,40}:[A-Za-z0-9]{2,80}$/;

export async function POST(req: Request) {
  let action = "";
  try {
    const body = await req.json();
    action = String(body?.action ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Send JSON like {\"action\":\"s3:DeleteBucket\"}" }, { status: 400 });
  }
  if (!ACTION.test(action)) {
    return NextResponse.json({ error: "Use the form service:Action, for example s3:DeleteBucket" }, { status: 400 });
  }
  const started = Date.now();
  try {
    const out = await iam.send(
      new SimulateCustomPolicyCommand({
        PolicyInputList: [ALLOW_ALL, QUARANTINE],
        ActionNames: [action],
      }),
    );
    const r = out.EvaluationResults?.[0];
    const denied = r?.EvalDecision === "explicitDeny";
    return NextResponse.json({
      action,
      decision: r?.EvalDecision ?? "unknown",
      denied,
      explanation: denied
        ? "Denied by AWSCompromisedKeyQuarantineV3. AWS blocks this for a quarantined key."
        : "Not on the quarantine list. Your own lockdown steps cover this, so act fast.",
      policy: "AWSCompromisedKeyQuarantineV3 (v4)",
      engine: "AWS IAM policy simulator (SimulateCustomPolicy), called live",
      ms: Date.now() - started,
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : "Error";
    return NextResponse.json({ action, error: `IAM simulator unavailable (${name})` }, { status: 502 });
  }
}
