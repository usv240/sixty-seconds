"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type Verdict = {
  action: string;
  label: string;
  who: string;
  decision: string;
  matched_statement: string;
};
export type VerdictFile = {
  policy: { name: string; version: string; updated: string; url: string };
  simulated_at: string;
  command: string;
  actions: Verdict[];
};
export type TimelineEvent = { t: number; event: string; api: string; source: string; url: string };
export type Card = {
  id: string;
  title: string;
  detail: string;
  order: number | null;
  trap: boolean;
  why: string;
  cli: string;
  source_url?: string;
};

type Phase = "idle" | "running" | "done";
type Tap = { t: number; step: string; ok: boolean };
type Feedback = { id: string; kind: "ok" | "trap" | "early"; text: string } | null;
type BoardRow = {
  player: string;
  team: string | null;
  score: number;
  seconds_used: number;
  correct_steps: number;
  total_steps: number;
};
type Board = { runs_today?: number; ready_today?: number; trap_rate?: number; top?: BoardRow[] };

const LIMIT = 60;
const FAKE_KEY = "AKIAEXAMPLEFAKE0KEY7";

const isDenied = (d: string) => d.toLowerCase().includes("deny");
const isDeactivate = (c: Card) => /deactivat/i.test(c.id) || /deactivat/i.test(c.title);

function realTime(t: number) {
  if (t < 0) {
    const a = Math.abs(t);
    return a >= 60 ? `${Math.floor(a / 60)} min ${a % 60} s before the push` : `${a} s before the push`;
  }
  if (t >= 60) {
    const m = Math.floor(t / 60);
    const s = Math.round(t % 60);
    return s ? `T+${m} min ${s} s` : `T+${m} min`;
  }
  return `T+${t} s`;
}

function shuffle<T>(xs: T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function prefersReduced() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function Game({
  verdicts,
  timeline,
  cards,
}: {
  verdicts: VerdictFile;
  timeline: TimelineEvent[];
  cards: Card[];
}) {
  const steps = useMemo(
    () => cards.filter((c) => !c.trap).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)),
    [cards],
  );
  const attackerMoves = useMemo(() => verdicts.actions.filter((a) => a.who === "attacker"), [verdicts]);
  const updateKeyVerdict = useMemo(
    () => verdicts.actions.find((a) => a.action === "iam:UpdateAccessKey"),
    [verdicts],
  );

  const events = useMemo(() => [...timeline].sort((a, b) => a.t - b.t), [timeline]);
  const maxT = Math.max(1, ...events.map((e) => e.t));
  const scale = maxT > 50 ? 50 / maxT : 1;
  const showAt = (t: number) => Math.max(0, t) * scale;
  const firstProbe = events.find((e) => /^(sts|ec2|iam:Get|iam:List|s3):?/i.test(e.api) && e.t > 0);
  const attackerStart = firstProbe ? Math.max(2, showAt(firstProbe.t)) : 15;

  const [name, setName] = useState("");
  const [team, setTeam] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [pushed, setPushed] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [deck, setDeck] = useState<Card[]>(() => [...cards].sort((a, b) => a.title.localeCompare(b.title)));
  const [done, setDone] = useState<string[]>([]);
  const [missed, setMissed] = useState<string[]>([]);
  const [trapHit, setTrapHit] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [showKeyDeny, setShowKeyDeny] = useState(false);
  const [log, setLog] = useState<Tap[]>([]);
  const [finalSeconds, setFinalSeconds] = useState(0);
  const [coe, setCoe] = useState<string | null>(null);
  const [coeSource, setCoeSource] = useState<string>("");
  const [board, setBoard] = useState<Board | null>(null);
  const [boardError, setBoardError] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const startRef = useRef(0);
  const doneAudio = useRef<HTMLAudioElement | null>(null);
  const drillRef = useRef<HTMLElement | null>(null);
  const endRef = useRef<HTMLElement | null>(null);
  const finished = useRef(false);

  const secs = elapsed / 1000;
  const remaining = Math.max(0, LIMIT - secs);
  const visible = phase === "idle" ? [] : events.filter((e) => showAt(e.t) <= secs);
  const attackTicks = phase === "idle" ? 0 : Math.max(0, Math.floor((secs - attackerStart) / 0.7) + (secs >= attackerStart ? 1 : 0));
  const attempts = attackerMoves.length ? attackTicks : 0;
  let blocked = 0;
  for (let i = 0; i < attempts; i++) if (isDenied(attackerMoves[i % attackerMoves.length].decision)) blocked++;
  const activeMove = attempts > 0 && phase === "running" ? attackerMoves[(attempts - 1) % attackerMoves.length]?.action : null;

  const loadBoard = useCallback(async (code: string) => {
    try {
      const q = code.trim() ? `?team=${encodeURIComponent(code.trim())}` : "";
      const r = await fetch(`/api/board${q}`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      setBoard((await r.json()) as Board);
      setBoardError(false);
    } catch {
      setBoardError(true);
    }
  }, []);

  useEffect(() => {
    loadBoard("");
  }, [loadBoard]);

  const finish = useCallback(
    (finalLog: Tap[], correct: number, trap: boolean) => {
      if (finished.current) return;
      finished.current = true;
      const s = Math.min(LIMIT, Math.round(((Date.now() - startRef.current) / 1000) * 10) / 10);
      setFinalSeconds(s);
      setPhase("done");
      doneAudio.current?.play().catch(() => {});
      const player = name.trim().slice(0, 24) || "Guest";
      const teamCode = team.trim().slice(0, 24) || null;
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: prefersReduced() ? "auto" : "smooth", block: "start" }), 120);
      fetch("/api/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ player, team: teamCode, seconds: s, correct, total: steps.length, trap }),
      })
        .catch(() => {})
        .finally(() => loadBoard(teamCode ?? ""));
      const coeTimeline = (finalLog.length ? finalLog : [{ t: s, step: "Clock ran out before a lockdown step", ok: false }]).slice(0, 20);
      fetch("/api/coe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ player, timeline: coeTimeline, seconds: s, trap }),
      })
        .then((r) => r.json())
        .then((d: { text?: string; source?: string }) => {
          setCoe(d.text || "The Correction of Error is resting for a moment. Your run is saved.");
          setCoeSource(d.source || "");
        })
        .catch(() => setCoe("The Correction of Error is resting for a moment. Your run is saved."));
    },
    [name, team, steps.length, loadBoard],
  );

  useEffect(() => {
    if (phase !== "running") return;
    const id = window.setInterval(() => {
      const e = Date.now() - startRef.current;
      setElapsed(e);
      if (e >= LIMIT * 1000) {
        window.clearInterval(id);
        setElapsed(LIMIT * 1000);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === "running" && elapsed >= LIMIT * 1000) finish(log, done.length, trapHit);
  }, [phase, elapsed, finish, log, done.length, trapHit]);

  function push() {
    if (phase === "running") return;
    const pager = new Audio("/audio/pager.mp3");
    pager.play().catch(() => {});
    doneAudio.current = new Audio("/audio/done.mp3");
    doneAudio.current.load();
    finished.current = false;
    setDeck(shuffle(cards));
    setDone([]);
    setMissed([]);
    setTrapHit(false);
    setFeedback(null);
    setShowKeyDeny(false);
    setLog([]);
    setCoe(null);
    setCoeSource("");
    setElapsed(0);
    setPushed(true);
    startRef.current = Date.now();
    setPhase("running");
    setTimeout(() => drillRef.current?.scrollIntoView({ behavior: prefersReduced() ? "auto" : "smooth", block: "start" }), 650);
  }

  function tap(card: Card) {
    if (phase !== "running" || done.includes(card.id)) return;
    const t = Math.round(((Date.now() - startRef.current) / 1000) * 10) / 10;
    const next = steps[done.length];
    if (card.trap) {
      const nl = [...log, { t, step: `Chose "${card.title}" (trap)`, ok: false }];
      setLog(nl);
      setTrapHit(true);
      setMissed((m) => (m.includes(card.id) ? m : [...m, card.id]));
      setFeedback({ id: card.id, kind: "trap", text: `Not quite: ${card.why}` });
      return;
    }
    if (next && card.id === next.id) {
      const nd = [...done, card.id];
      const nl = [...log, { t, step: card.title, ok: true }];
      setDone(nd);
      setLog(nl);
      setMissed((m) => m.filter((x) => x !== card.id));
      if (isDeactivate(card)) setShowKeyDeny(true);
      setFeedback({ id: card.id, kind: "ok", text: card.why || "Right call. That is the next step." });
      if (nd.length === steps.length) finish(nl, nd.length, trapHit);
      return;
    }
    const nl = [...log, { t, step: `Tried "${card.title}" early`, ok: false }];
    setLog(nl);
    setMissed((m) => (m.includes(card.id) ? m : [...m, card.id]));
    setFeedback({ id: card.id, kind: "early", text: "Good step, slightly early. Something else comes first." });
  }

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied((c) => (c === id ? null : c)), 1600);
    } catch {
      setCopied(null);
    }
  }

  const trapCount = cards.filter((c) => c.trap).length;
  const correct = done.length;
  const ready = correct === steps.length && !trapHit;
  const mm = Math.floor(remaining / 60);
  const ss = Math.floor(remaining % 60);
  const clock = `${String(mm).padStart(1, "0")}:${String(ss).padStart(2, "0")}`;

  return (
    <>
      <div className="start" id="start">
        <form
          className="start-form"
          onSubmit={(e) => {
            e.preventDefault();
            push();
          }}
        >
          <label className="field">
            <span>Your name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              placeholder="Alex"
              autoComplete="nickname"
            />
          </label>
          <label className="field">
            <span>Team code (optional)</span>
            <input
              value={team}
              onChange={(e) => setTeam(e.target.value)}
              maxLength={24}
              placeholder="LOFT"
              autoCapitalize="characters"
            />
          </label>
          <button type="submit" className="push" data-testid="push" disabled={phase === "running"}>
            {phase === "running" ? "Drill running" : phase === "done" ? "Push it again" : "Push the key"}
          </button>
        </form>
        {pushed && (
          <pre className="terminal" aria-label="A practice git push with a fake key">
            <code>
              <span className="prompt">$</span> git push origin main{"\n"}
              <span className="dim">remote: config/.env</span> aws_access_key_id = <mark>{FAKE_KEY}</mark>
              {"\n"}
              <span className="dim">To github.com:you/weekend-project.git</span>{"\n"}
              {"   "}a1b2c3d..e4f5a6b  main -&gt; main{"\n"}
              <span className="dim"># Practice key. Not real, never was.</span>
            </code>
          </pre>
        )}
      </div>

      <section
        className={`drill ${phase}`}
        id="drill"
        ref={drillRef}
        aria-labelledby="drill-title"
      >
        <div className="clockbar" role="timer" aria-live="off">
          <div className="clock-num">
            <span className="clock-label">Time left</span>
            <strong>{phase === "idle" ? "1:00" : clock}</strong>
          </div>
          <div className="meter" aria-label="Attacker attempts">
            <span className="clock-label">Attacker attempts</span>
            <strong>{attempts}</strong>
            <span className="meter-sub">
              {blocked} stopped by the AWS quarantine policy
            </span>
          </div>
          <div className="progress" aria-hidden="true">
            <i style={{ transform: `scaleX(${phase === "idle" ? 0 : Math.min(1, secs / LIMIT)})` }} />
          </div>
        </div>

        <h2 id="drill-title" className="drill-title">
          {phase === "idle" ? "The drill starts when you push" : phase === "running" ? "Lock it down" : "Drill complete"}
        </h2>

        <div className="drill-grid">
          <div className="feed">
            <h3>What happens out there</h3>
            <p className="note">Pieced together from public research. Times compressed to fit sixty seconds.</p>
            {phase === "idle" ? (
              <p className="empty">Events from real incident write-ups stream in here once the key is out.</p>
            ) : (
              <ol className="events">
                {visible.map((e, i) => (
                  <li key={`${e.t}-${i}`} className="event">
                    <span className="event-t">{realTime(e.t)}</span>
                    <span className="event-text">{e.event}</span>
                    <span className="event-meta">
                      <code>{e.api}</code>
                      <a href={e.url} target="_blank" rel="noreferrer">
                        {e.source}
                      </a>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="lockdown">
            <h3>Your lockdown, in order</h3>
            <p className="note">Tap the steps in the order you would take them. {trapCount === 1 ? "One of these is a trap." : trapCount > 1 ? `${trapCount === 2 ? "Two" : trapCount} of these are traps.` : ""}</p>
            <ul className="cards">
              {deck.map((c) => {
                const ok = done.includes(c.id);
                const miss = missed.includes(c.id) && !ok;
                const state = ok ? "ok" : miss ? (c.trap ? "trap" : "early") : "";
                const pos = ok ? done.indexOf(c.id) + 1 : null;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      className={`card ${state}`}
                      data-testid="card"
                      data-card-id={c.id}
                      onClick={() => tap(c)}
                      disabled={phase !== "running" || ok}
                      aria-pressed={ok}
                    >
                      <span className="card-title">
                        {c.title}
                        {pos !== null && <span className="card-pos">Step {pos}</span>}
                      </span>
                      <span className="card-detail">{c.detail}</span>
                      {feedback && feedback.id === c.id && (
                        <span className={`card-feedback ${feedback.kind}`} role="status">
                          {feedback.text}
                        </span>
                      )}
                    </button>
                    {ok && isDeactivate(c) && showKeyDeny && (
                      <div className="keydeny" role="note">
                        <strong>Why a trusted identity does this.</strong> The simulator shows the leaked key itself is{" "}
                        <b>denied iam:UpdateAccessKey</b>
                        {updateKeyVerdict && isDenied(updateKeyVerdict.decision) ? " (an explicit deny)" : ""} by{" "}
                        {verdicts.policy.name} ({verdicts.policy.version}). So the off switch is flipped from your own admin
                        role or console session, never from the leaked key.
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="referee" id="referee">
          <div className="referee-head">
            <h3>Referee: AWS IAM policy simulator</h3>
            <p>
              Computed with the IAM policy simulator from the real AWSCompromisedKeyQuarantineV3 policy.{" "}
              <a href={verdicts.policy.url} target="_blank" rel="noreferrer">
                {verdicts.policy.name} ({verdicts.policy.version}, updated {verdicts.policy.updated})
              </a>
            </p>
          </div>
          <p className="referee-kind">
            Quarantine blocks the costly moves first. Reading data is why your own steps still matter.
          </p>
          <ul className="verdicts">
            {verdicts.actions.map((v) => {
              const denied = isDenied(v.decision);
              return (
                <li
                  key={v.action + v.who}
                  className={`verdict ${denied ? "denied" : "allowed"} ${activeMove === v.action ? "active" : ""}`}
                >
                  <span className="v-label">
                    {v.label}
                    <span className="v-who">{v.who === "attacker" ? "Attacker move" : "Cleanup move"}</span>
                  </span>
                  <code className="v-action">{v.action}</code>
                  <span className="v-decision">
                    {denied ? `Denied by ${verdicts.policy.name} (${verdicts.policy.version})` : "Allowed"}
                  </span>
                  <span className="v-match">Matched: {v.matched_statement}</span>
                </li>
              );
            })}
          </ul>
          <details className="cmd">
            <summary>See the simulator command</summary>
            <pre>
              <code>{verdicts.command}</code>
            </pre>
          </details>
        </div>
      </section>

      {phase === "done" && (
        <section className="end" id="result" ref={endRef} aria-labelledby="result-title">
          <div className="score">
            <h2 id="result-title">{ready ? "Locked down. You are ready." : "Good practice. Run it once more."}</h2>
            <dl className="score-grid">
              <div>
                <dt>Steps in order</dt>
                <dd>
                  {correct}/{steps.length}
                </dd>
              </div>
              <div>
                <dt>Time</dt>
                <dd>{finalSeconds.toFixed(1)} s</dd>
              </div>
              <div>
                <dt>Trap</dt>
                <dd>{trapHit ? "Caught you once" : "Avoided"}</dd>
              </div>
              <div>
                <dt>Attacker attempts</dt>
                <dd>{attempts}</dd>
              </div>
            </dl>
          </div>

          <article className="coe" data-testid="coe" aria-busy={coe === null}>
            <h3>Correction of Error</h3>
            <p className="note">
              Blameless, in the Amazon style, written for your run by Amazon Bedrock (Claude Haiku 4.5)
              {coeSource === "fallback" ? ". This one came from the built-in template." : "."}
            </p>
            {coe === null ? (
              <div className="skeleton" aria-label="Writing your Correction of Error">
                <i />
                <i />
                <i />
                <i />
              </div>
            ) : (
              <div className="coe-text">{coe}</div>
            )}
          </article>

          <article className="checklist" data-testid="checklist" id="checklist">
            <div className="checklist-head">
              <h3>If my key leaks</h3>
              <button type="button" className="ghost" onClick={() => window.print()}>
                Print
              </button>
            </div>
            <ol>
              {steps.map((c) => (
                <li key={c.id}>
                  <strong>{c.title}</strong>
                  <span>{c.detail}</span>
                  {c.cli && (
                    <div className="cli">
                      <pre>
                        <code>{c.cli}</code>
                      </pre>
                      <button type="button" className="ghost small" onClick={() => copy(c.id, c.cli)}>
                        {copied === c.id ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </article>
        </section>
      )}

      <section className="board" data-testid="board" id="board" aria-labelledby="board-title">
        <h2 id="board-title">Room board</h2>
        <div className="board-stats">
          <div>
            <strong>{board?.ready_today ?? 0}</strong>
            <span>ready today</span>
          </div>
          <div>
            <strong>{board?.trap_rate ?? 0}%</strong>
            <span>picked the trap at least once</span>
          </div>
          <div>
            <strong>{board?.runs_today ?? 0}</strong>
            <span>drills run today</span>
          </div>
        </div>
        {board?.top && board.top.length > 0 ? (
          <ol className="top">
            {board.top.map((r, i) => (
              <li key={`${r.player}-${i}`}>
                <span className="top-name">
                  {r.player}
                  {r.team ? <em>{r.team}</em> : null}
                </span>
                <span className="top-num">
                  {r.correct_steps}/{r.total_steps} in {Number(r.seconds_used).toFixed(1)} s
                </span>
                <span className="top-score">{r.score}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty">{boardError ? "The board is warming up. Your run still counts." : "Be the first name on today's board."}</p>
        )}
      </section>
    </>
  );
}
