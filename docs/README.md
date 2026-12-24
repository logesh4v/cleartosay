# Build records

Every report written while ClearToSay was built, kept as the evidence behind
the numbers in the main README and the article. Paths inside them are relative
to the repository root. Home directories are shown as `~`; the gateway's owner
runbooks (`gateway/DEPLOY-PLAN.md`, `gateway/AMPLIFY-WIRING-TODO.md`,
`gateway/run-iam-2-16.sh`) keep the absolute paths they were run with, because
`gateway/test/runbook.test.ts` pins their exact commands.

| Folder | What is in it |
|---|---|
| [`verifier/`](verifier/) | `VERIFIER-RULES.md`, the checker's rules (what makes a fact CLEAR), and `VERIFIER-REPORT*.md`, one report per verifier change: the failing cases, the fix, the test counts |
| [`redteam/`](redteam/) | `REDTEAM-1.md` to `REDTEAM-39.md`: 39 rounds of hostile attack drafts against the verifier, each with the attacks, what got through and how it was closed. Round 38: 0 false CLEAR on 64 attacks, 0 false HOLD on 48 correct posts; round 39 found one false CLEAR ("Entry is free." against two conflicting sources), closed |
| [`gateway/`](gateway/) | The publish gate: `GATEWAY-PREP.md` (design), `GATEWAY-FIX-1..7.md` (fixes), `GATEWAY-LIVE-1.md` (the live run: Amazon Bedrock AgentCore Gateway with the Cedar policy in enforce mode, the default-deny test) |
| [`app/`](app/) | The Amplify app: `APP-BUILD-1/2.md` (first build, Gen 2), `APP-DEPLOY-1.md` (the Gen 3 deploy, row level security tests), `APP-PUBLISH-1.md` (publish from the app) |
| [`rounds/`](rounds/) | `FIX-ROUND-1..3.md`: fix rounds after reviews of the whole submission (live Nova prompt fix, roles and quotas, parallel Nova calls, two span bugs, the landing page) |

Other evidence lives next to its code:

- `compare/`: Nova 2 Lite alone against Nova + the code check, on 20 labelled drafts (`RESULT-1.md`) and on the 112-case red-team set (`RESULT-64.md`), with every raw output (`*.jsonl`).
- `app-gen3/proof/`: live logs from the deployed app (publish runs, roles, the end-to-end browser test runs `fr3-e2e.log` and `fr4-e2e.log`), the measured cost (`COST-1.md`) and the AWS Agent Toolkit proof (`AGENT-TOOLKIT/`).
- `submission/`: the demo video's build (`video/v2/`, report `VIDEO-REPORT-2.md`), its script, the upload text and captions (`youtube/`), and the article.
