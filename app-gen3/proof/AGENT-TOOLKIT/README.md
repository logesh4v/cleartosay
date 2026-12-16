# Agent Toolkit proof: the official AWS Amplify skill, installed and used

Collected 2026-12-16 by the FIX-ROUND-2 worker from real files and real command output only.
Home paths are shown as `~`. No account secrets appear here.

## 1. Installed through the AWS CLI Agent Toolkit

`installed.txt` holds the raw output. In short:

- `aws agent-toolkit list-installed-skills` lists `aws-amplify` for Kiro at
  `~/.kiro/skills/aws-amplify/SKILL.md` (and for two other agent folders).
- `aws agent-toolkit check-skill-updates` returns an empty list: the installed copy is current.
- `~/.kiro/skills/.aws-cli-skills.lock` (the AWS CLI's skill lock file) and the skill folder were
  both written at 2026-12-08 04:13 IST. `.aws-skill-metadata` reads `{"version": "v3"}`.
  `SKILL.md` frontmatter is `name: aws-amplify`; the folder has 98 reference files.

**Gap:** the terminal session that ran the install (`aws agent-toolkit add-skill --skill-name
aws-amplify`, the command in the Amplify guide "Deploy with AI agents") on 2026-12-08 was not
found in the Kiro Crew transcripts. The evidence of installation is the CLI's own listing and lock
file above, not a recording of the install.

## 2. Used during the Gen 3 build

Transcript excerpts from the Kiro Crew session that ported ClearToSay to Amplify Gen 3
(`~/.kiro/crew/sessions/dashboard_chat-566-1797220541.jsonl`, tool-result events). Each line is a
read of a skill reference file by the building agent. Times converted to IST.

| IST, 2026-12-14 | Skill file read | What it shaped |
|---|---|---|
| 09:34:16 | `references/` (listing) | choosing the Gen 3 path |
| 09:34:29 | `references/getting-started.md` | `aws amplifygen3 create`, `app-gen3/amplify.jsonc` |
| 09:34:29 | `references/agent-workflows.md` | the deploy loop the agent followed |
| 09:34:29 | `references/backend-start.md` | backend in `amplify.jsonc` |
| 09:35:06 | `references/integration-aws.md` | the Bedrock integration pinned to Nova 2 Lite |
| 09:35:06 | `references/backend-available.md` | managed Postgres and auth choice |
| 09:35:07 | `references/backend-database-cloud.md` | `app-gen3/migrations/` and cloud migrations on deploy |
| 11:39:01 | `references/backend-page-with-login.md` | sign-in page in `app-gen3/web/main.ts` |
| 11:39:01 | `references/backend-sdk-auth.md` | `@aws-amplifygen3/backend-client-js` auth calls |
| 11:56:05 | `references/core-app.md` | app and environment setup |
| 20:03:59 | `references/deployment-ci-cd.md` | `deploy --prebuilt` |
| 20:05:38 | `references/backend-auth-config.md`, `references/backend-auth-signup-email.md` | invite-only sign-in (`disableSignUp` in `amplify.jsonc`) |
| 20:15:43 | `references/logs.md` | reading the compute runtime log for proofs |

A second session (`dashboard_chat-570-1797271145.jsonl`, 2026-12-14 23:31-23:34 IST) listed
`references/` four times while wiring Publish.

The "what it shaped" column is this worker's reading of where each topic appears in the code;
the transcripts record the reads, not a file-by-file mapping.

## 3. Files that carry the skill's patterns

- `app-gen3/amplify.jsonc`: Gen 3 project file (`aws amplifygen3`), `deploy` block, invite-only auth.
- `app-gen3/migrations/20261214143000_create_team_tables.sql` lines 5-7: the comment names "the
  skill's pattern for 'members who see each other'" (a SECURITY DEFINER helper in a private
  schema), reused by the FIX-ROUND-2 migrations.
- `app/GEN3-NOTES.md` lines 3-9 and 98-100: research notes that cite the installed skill as the
  source for the Gen 3 decision.
- The Gen 3 CLI itself recommends the skill on every deploy
  (`Install the Amplify Gen 3 skill ... aws agent-toolkit add-skill --skill-name aws-amplify`,
  seen in FIX-ROUND-1 deploy output).

## 4. History

`app/AGENT-TOOLKIT-PROOF.md` is from the earlier Gen 2 pass and records the skill as not
installed at that time. It is kept as history; the Gen 3 app in `app-gen3/` is the submission.
