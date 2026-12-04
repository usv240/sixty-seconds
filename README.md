# Sixty Seconds

Bots find a leaked AWS key in about a minute. AWS steps in within seconds. The off switch is yours. Practise it in sixty.

**Live:** https://preview-q5qb--sixty-seconds.amplify.app

![Home](docs/1-hero.png)
![The drill](docs/2-drill.png)
![Your result](docs/3-result.png)
![Ask IAM](docs/5-ask-iam.png)

## Why

- **About 1 minute** from a key landing on public GitHub to the first attacker use, in a Comparitech honeypot test. ([Comparitech](https://www.comparitech.com/blog/information-security/github-honeypot/))
- **About 10 seconds** for AWS to apply its quarantine policy to an exposed key, in one Unit 42 test. ([Unit 42](https://unit42.paloaltonetworks.com/detecting-exposed-aws-iam-credentials/))
- **28.65 million** secrets pushed to public GitHub in 2025. ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/))

AWS protects you fast. The rest of the cleanup is yours, and it goes best when you have practised it. The attacker timeline in the drill is pieced together from public research; every source is listed in `data/timeline.json`.

## What makes it different

- **AWS decides every answer.** Whether an action is blocked comes from the real AWS managed policy `AWSCompromisedKeyQuarantineV3`, checked with the AWS IAM policy simulator. No hand-written answer key.
- **The trap is real.** A quarantined key is denied `iam:UpdateAccessKey` and `iam:DeleteAccessKey`, so the leaked key cannot switch itself off. You have to use a different identity, just like in a real incident.
- **You leave with something useful.** Every run ends with a short Correction of Error written by Amazon Bedrock and a checklist you can keep.

## How to play

1. Open the live link and press **Push the key**. The pager goes off: your key is on GitHub.
2. Tap the response cards in the order you would do them. Watch the attacker clock.
3. Avoid the trap cards. If you pick one, AWS shows you why it is denied.
4. Read your Correction of Error and checklist, then try **Ask IAM** with any action.

## Architecture

```mermaid
flowchart LR
  U[Browser] --> H[Amplify Hosting<br/>Next.js]
  H --> R1["/api/run and /api/board"]
  H --> R2["/api/coe"]
  H --> R3["/api/ask-iam"]
  R1 -->|"rpc record_run / room_board"| D[Amplify Data API]
  D --> P[(Amplify managed Postgres<br/>row-level security,<br/>security definer functions)]
  R2 -->|Converse| B[Amazon Bedrock<br/>Claude Haiku 4.5]
  R3 -->|SimulateCustomPolicy| I[AWS IAM policy simulator]
  R3 -.->|backup check| Q[data/quarantine-policy.json]
  subgraph Build time
    S[scripts/simulate.sh] --> I2[IAM policy simulator<br/>AWSCompromisedKeyQuarantineV3] --> V[data/verdicts.json]
    PO[Amazon Polly] --> A[public/audio<br/>pager.mp3, done.mp3]
  end
```

- `/api/run` saves a finished run and `/api/board` reads the room scoreboard. Both call Postgres functions through the Amplify Data API (`lib/backend.ts`).
- `/api/coe` sends your timeline to Amazon Bedrock (Converse API) and returns the Correction of Error. If Bedrock is unavailable it returns a plain written version so the page always finishes.
- `/api/ask-iam` asks the IAM policy simulator about any action with the quarantine policy layered on top. If the simulator call is unavailable, it checks the same policy document in `data/quarantine-policy.json`, so the answer stays the same.
- `scripts/simulate.sh` fetches the live `AWSCompromisedKeyQuarantineV3` policy and runs the simulator to produce the verdicts used by the drill.

## AWS services

| Service | What it does | How |
| --- | --- | --- |
| AWS Amplify Hosting | Serves the Next.js app and its API routes | Gen 3 app deployed to `us-west-2` |
| Amplify Data API + managed Postgres | Stores runs and the room scoreboard | `record_run` and `room_board` security definer functions, row-level security on tables |
| Amazon Bedrock | Writes the Correction of Error | Converse API with Claude Haiku 4.5 |
| AWS IAM policy simulator | Decides allowed or denied | `SimulateCustomPolicy` with `AWSCompromisedKeyQuarantineV3`, live in Ask IAM and at build time in `scripts/simulate.sh` |
| Amazon Polly | Pager and finish sounds | Generated once into `public/audio` |

## Test it

On the live app:

1. Press **Push the key**.
2. Tap a trap card, such as "Delete the key using the leaked key itself" or "Done: AWS quarantined the key". You see **Not quite** with the AWS reason.
3. Tap the cards in the correct order to finish.
4. See your Correction of Error and checklist.
5. In **Ask IAM**, type `s3:DeleteBucket`: **Denied**. Type `sts:GetCallerIdentity`: **Allowed**.

With curl:

```bash
B=https://preview-q5qb--sixty-seconds.amplify.app

# Room scoreboard
curl -s $B/api/board
# {"runs_today":7,"ready_today":2,"trap_rate":71,"top":[{"player":"Builder","team":null,"score":980,"seconds_used":4,"correct_steps":7,"total_steps":7}, ...]}

# Ask IAM
curl -s -X POST $B/api/ask-iam -H 'content-type: application/json' -d '{"action":"s3:DeleteBucket"}'
# {"action":"s3:DeleteBucket","decision":"explicitDeny","denied":true,"explanation":"Denied by AWSCompromisedKeyQuarantineV3. ...","policy":"AWSCompromisedKeyQuarantineV3 (v4)","engine":"...","ms":220}

curl -s -X POST $B/api/ask-iam -H 'content-type: application/json' -d '{"action":"sts:GetCallerIdentity"}'
# {"action":"sts:GetCallerIdentity","decision":"allowed","denied":false, ...}

# Correction of Error from Amazon Bedrock
curl -s -X POST $B/api/coe -H 'content-type: application/json' \
  -d '{"player":"Judge","seconds":9.2,"trap":false,"timeline":[{"t":2.1,"step":"Deactivate the leaked key","ok":true},{"t":5.0,"step":"Check CloudTrail for what the key did","ok":true}]}'
# {"source":"bedrock","model":"us.anthropic.claude-haiku-4-5-20251001-v1:0","text":"Summary\n\nJudge completed a practice drill ..."}
```

The `engine` field in Ask IAM tells you whether the answer came from the live simulator call or the backup check against the same policy document.

## Run or deploy it yourself

Run locally:

```bash
npm install
# .env.local
# AMPLIFY_BACKEND_URL=...
# AMPLIFY_BACKEND_PUBLISHABLE_KEY=...
# BEDROCK_REGION=us-west-2
# BEDROCK_MODEL_ID=us.anthropic.claude-haiku-4-5-20251001-v1:0
npm run dev
```

Deploy to AWS Amplify (Gen 3):

```bash
aws amplifygen3 create --region us-west-2
aws amplifygen3 local backend add --region us-west-2
aws amplifygen3 integration connect bedrock --region us-west-2
aws amplifygen3 deploy --region us-west-2
```

The database schema and functions are in `migrations/`. To refresh the drill verdicts from the live AWS policy, run `bash scripts/simulate.sh`.

## Sources

- Comparitech, GitHub honeypot: https://www.comparitech.com/blog/information-security/github-honeypot/
- Unit 42, Detecting exposed AWS IAM credentials: https://unit42.paloaltonetworks.com/detecting-exposed-aws-iam-credentials/
- GitGuardian, The State of Secrets Sprawl 2026: https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/
- AWS managed policy AWSCompromisedKeyQuarantineV3: https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AWSCompromisedKeyQuarantineV3.html
- Full attacker timeline sources: `data/timeline.json`

## What is next

- More drills: an exposed S3 bucket and a runaway bill.
- Team mode, so a whole room can run the drill together.
- A read-only "check my account" mode that looks for old access keys.
