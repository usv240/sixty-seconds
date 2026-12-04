"use client";

import { useState } from "react";

type Answer = {
  action: string;
  decision?: string;
  denied?: boolean;
  explanation?: string;
  ms?: number;
  engine?: string;
  error?: string;
};

const SUGGESTIONS = ["s3:DeleteBucket", "ec2:RunInstances", "iam:CreateUser", "sts:GetCallerIdentity", "dynamodb:Scan"];

export default function AskIam() {
  const [action, setAction] = useState("s3:DeleteBucket");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);

  async function ask(a: string) {
    setAction(a);
    setBusy(true);
    setAnswer(null);
    try {
      const res = await fetch("/api/ask-iam", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: a }),
      });
      setAnswer(await res.json());
    } catch {
      setAnswer({ action: a, error: "Could not reach the IAM simulator" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ask-iam" id="ask-iam" aria-labelledby="ask-iam-title" data-testid="ask-iam">
      <h2 id="ask-iam-title">Ask IAM live</h2>
      <p className="ask-iam-lede">
        Type any AWS action. This page calls the AWS IAM policy simulator right now with AWS&apos;s real
        AWSCompromisedKeyQuarantineV3 policy and shows its answer: could a leaked key do this?
      </p>
      <form
        className="ask-iam-form"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(action);
        }}
      >
        <label htmlFor="ask-iam-input" className="sr-only">
          AWS action
        </label>
        <input
          id="ask-iam-input"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          placeholder="s3:DeleteBucket"
        />
        <button type="submit" disabled={busy}>
          {busy ? "Asking IAM..." : "Ask IAM"}
        </button>
      </form>
      <div className="ask-iam-chips">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" onClick={() => void ask(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>
      <div className="ask-iam-answer" aria-live="polite">
        {answer?.error && <p className="ask-iam-error">{answer.error}</p>}
        {answer && !answer.error && (
          <p className={answer.denied ? "ask-iam-denied" : "ask-iam-allowed"}>
            <strong>{answer.denied ? "Denied" : "Allowed"}</strong> <code>{answer.action}</code>
            <span> {answer.explanation}</span>
            <small> {answer.engine?.startsWith("AWS IAM") ? `Live from the IAM policy simulator in ${answer.ms} ms.` : "Checked against the real policy document."}</small>
          </p>
        )}
      </div>
    </section>
  );
}
