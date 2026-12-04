# Sixty Seconds build contract (internal; removed before judging)

Plan: ../PLAN.md (locked). Facts: ../FACTS.md (sourced timeline, quarantine policy, lockdown steps). Session ends 4:55 PM PT; every commit must be between 4:00 and 4:55.

## Stack
- Next.js 16.5 App Router, TypeScript, no Tailwind, on AWS Amplify Gen 3 (us-west-2). Never add `export const dynamic`. Only the lead deploys, commits and pushes.
- Backend: Amplify managed Postgres; `migrations/20261204000655_runs_and_room_board.sql` gives rpc `record_run(p_player, p_team, p_seconds, p_correct, p_total, p_trap)` and `room_board(p_team)`. Server code calls `POST {AMPLIFY_BACKEND_URL}/rest/rpc/<fn>` with header `apikey: {AMPLIFY_BACKEND_PUBLISHABLE_KEY}` only.
- Bedrock: env `BEDROCK_REGION` and `BEDROCK_MODEL_ID` (Claude Haiku 4.5 inference profile) are injected by the Amplify Bedrock integration. Use `@aws-sdk/client-bedrock-runtime` ConverseCommand from a route handler.

## Data files (owned by the IAM agent)
- `data/verdicts.json`: `{ "policy": {"name":"AWSCompromisedKeyQuarantineV3","version":"v4","updated":"2026-11-09","url":"..."}, "simulated_at": ISO, "command": "aws iam simulate-custom-policy ...", "actions": [ {"action":"ec2:RunInstances","label":"Start servers to mine crypto","who":"attacker","decision":"explicitDeny|allowed","matched_statement":"<Sid or snippet>"} ] }` computed with the REAL policy via the IAM policy simulator.
- `data/timeline.json`: `[ {"t": seconds, "event": "plain words", "api": "ec2:RunInstances", "source": "Unit 42", "url": "..."} ]` composite from FACTS.md.
- `data/cards.json`: the lockdown cards in AWS's recommended order plus the trap card: `[ {"id","title","detail","order": n or null, "trap": bool, "why", "cli"} ]`.
- `public/audio/pager.mp3`, `public/audio/done.mp3`: Polly generative voice.

## Routes (frontend agent)
- `POST /api/coe` body `{player, timeline:[{t, step, ok}], seconds, trap}` -> Bedrock writes a short blameless Amazon-style Correction of Error (impact, timeline, root cause, what went well, action items). Fallback text if Bedrock fails.
- `POST /api/run` -> proxies `record_run`; `GET /api/board?team=` -> proxies `room_board`.

## House style
Light mode default, mobile first, no emojis, no em dashes, kind to AWS ("AWS steps in within seconds"; never "AWS failed"). Every number shows its source link. Timeline labelled "pieced together from public research". The $669 story never appears on screen.
