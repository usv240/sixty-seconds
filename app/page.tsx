import AskIam from "@/components/AskIam";
import Game, { type Card, type TimelineEvent, type VerdictFile } from "@/components/Game";
import verdictsData from "@/data/verdicts.json";
import timelineData from "@/data/timeline.json";
import cardsData from "@/data/cards.json";

const raw = timelineData as unknown as { note?: string; events?: TimelineEvent[] } | TimelineEvent[];
const timeline: TimelineEvent[] = Array.isArray(raw) ? raw : (raw.events ?? []);
const verdicts = verdictsData as unknown as VerdictFile;
const cards = cardsData as unknown as Card[];

const stats = [
  {
    num: "~1 min",
    label: "from a public push to the first attacker use of a leaked key",
    source: "Comparitech honeypot",
    url: "https://www.comparitech.com/blog/information-security/github-honeypot/",
  },
  {
    num: "~10 s",
    label: "for AWS to attach its quarantine policy to the leaked user, in one test",
    source: "Unit 42, Palo Alto Networks",
    url: "https://unit42.paloaltonetworks.com/detecting-exposed-aws-iam-credentials/",
  },
  {
    num: "28.65M",
    label: "new secrets pushed to public GitHub in 2025",
    source: "GitGuardian, State of Secrets Sprawl 2026",
    url: "https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/",
  },
];

const different = [
  {
    title: "AWS's own policy is the referee.",
    body: "Every Allowed or Denied is computed by the IAM policy simulator against the real AWS managed policy AWSCompromisedKeyQuarantineV3 (v4). Not a quiz with made-up answers.",
    service: "AWS IAM",
    tryIt: true,
  },
  {
    title: "The trap is real.",
    body: "The simulator shows a quarantined key cannot switch itself off: iam:UpdateAccessKey and iam:DeleteAccessKey are denied, so you finish from a trusted identity. Most people guess wrong.",
    service: "AWS IAM",
  },
  {
    title: "You leave with your own incident report and checklist.",
    body: "Amazon Bedrock (Claude Haiku 4.5) writes an Amazon-style Correction of Error from your run. Amazon Polly is the pager. AWS Amplify hosts it and keeps the room board.",
    service: "Amazon Bedrock, Amazon Polly, AWS Amplify",
  },
];

const built = [
  {
    name: "AWS Amplify",
    what: "Hosts the app and its backend, with a preview and a production environment.",
    how: "Managed Postgres stores every run and the room board. The guest role reaches data only through security definer functions, with row-level security on the table.",
    why: "One place to ship the page, the data and the guest access, so a drill can go from idea to live link in an hour.",
  },
  {
    name: "AWS IAM policy simulator",
    what: "The referee. Every Allowed and Denied on this page is a real simulator verdict.",
    how: "We ran the attacker and cleanup actions against the real AWS managed policy AWSCompromisedKeyQuarantineV3.",
    why: "No guessing what quarantine blocks. You see the same answer AWS would give.",
  },
  {
    name: "Amazon Bedrock, Claude Haiku 4.5",
    what: "Writes your Correction of Error after each drill.",
    how: "A route handler sends your step timeline to the Converse API and gets back a short, blameless write-up.",
    why: "The Correction of Error is how Amazon teams learn from incidents. Practising the write-up builds the habit.",
  },
  {
    name: "Amazon Polly",
    what: "The pager voice that starts the clock and the voice that ends it.",
    how: "Generative voice, rendered once to audio files and played on your tap.",
    why: "A real page sounds urgent. Hearing it makes the drill feel like the moment you are preparing for.",
  },
];

export default function Home() {
  return (
    <>
      <header className="bar">
        <a href="#top" className="wordmark">
          Sixty Seconds
        </a>
        <nav aria-label="Sections">
          <a href="#drill">Drill</a>
          <a href="#referee">Referee</a>
          <a href="#board">Board</a>
          <a href="#built">Built on AWS</a>
        </nav>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <h1 id="hero-title">Sixty Seconds</h1>
          <p className="hook">
            Bots find a leaked AWS key in about a minute. AWS steps in within seconds. The off switch is yours.
            Practise it in sixty.
          </p>
          <ul className="stats">
            {stats.map((s) => (
              <li key={s.num}>
                <strong>{s.num}</strong>
                <span>{s.label}</span>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.source}
                </a>
              </li>
            ))}
          </ul>
          <section className="different" aria-labelledby="different-title">
            <h2 id="different-title">What makes this different</h2>
            <ul>
              {different.map((d) => (
                <li key={d.title}>
                  <span className="different-service">{d.service}</span>
                  <strong>{d.title}</strong>
                  <span>
                    {d.body}
                    {"tryIt" in d && d.tryIt && (
                      <>
                        {" "}
                        <a href="#ask-iam">Try it: Ask IAM live.</a>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <Game verdicts={verdicts} timeline={timeline} cards={cards} />
        </section>

        <AskIam />

        <section className="built" id="built" aria-labelledby="built-title">
          <h2 id="built-title">Built on AWS</h2>
          <div className="built-list">
            {built.map((b) => (
              <article key={b.name} className="built-item">
                <h3>{b.name}</h3>
                <dl>
                  <div>
                    <dt>What</dt>
                    <dd>{b.what}</dd>
                  </div>
                  <div>
                    <dt>How</dt>
                    <dd>{b.how}</dd>
                  </div>
                  <div>
                    <dt>Why</dt>
                    <dd>{b.why}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="foot">
        <p className="foot-name">Sixty Seconds</p>
        <p>Built at the AWS re:Invent 2026 Builder Loft in one hour.</p>
        <p className="foot-small">
          Every key on this page is fake. Timeline pieced together from public research by Unit 42, Orca Security
          and Comparitech.
        </p>
      </footer>
    </>
  );
}
