# I built ClearToSay: it holds a wrong number before anyone posts it, on AWS Amplify

*Written for the AWS Amplify Your Ideas Competition. Category: #commercial-potential.*

- Live app, no sign-in needed to try it: https://preview-h2hs--cleartosay.amplify.app
- Code (Apache-2.0): https://github.com/logesh4v/cleartosay
- Demo video (2:46): https://youtu.be/zWfnptTqxtk (the same file is on the repo's release page: https://github.com/logesh4v/cleartosay/releases/tag/demo-video-v2)

## TL;DR

ClearToSay checks every fact in a draft post against the sources a team approved, before anyone posts it. It answers CLEAR with the source line behind each fact, or HOLD with the exact part that does not match. It runs on AWS Amplify Gen 3 in Sydney, with Amazon Nova 2 Lite on Amazon Bedrock and Amazon Bedrock AgentCore Gateway [code: app-gen3/amplify.jsonc; gateway/src/novaExtractor.ts:24; gateway/gateway/policy.cedar]. The property that matters: the model only marks the words, and plain code makes the call, so a wrong guess from the model can cause a HOLD but not a CLEAR [code: gateway/src/novaExtractor.ts]. On 64 attack drafts that double or drop one word, Nova alone called 60 clear; Nova with the code check called none [code: compare/RESULT-64.md]. Anyone can try it at the link above without an account.

## The problem

This is a synthetic scenario, and the demo team is built on it. Meena runs communications for a community study group. On a Friday evening she is about to schedule a post to 4,000 members. The poster says "Hall B, 120 seats." The venue's email from Tuesday says 80. If the post goes out, 40 people turn up to a hall with nowhere to sit, and the correction costs more trust than the first post.

Any team that publishes facts under its own name has this problem: user groups, college clubs, event organisers, maintainers writing release notes. The demands pull against each other:

- **Speed.** The check has to answer in seconds, before the person gives up and posts.
- **Precision.** One wrong digit or one doubled word is the whole error.
- **Explanation.** "Looks wrong" is not enough. The person needs the exact part and the source that disagrees.
- **Trust in the gate.** A post that was checked must be the post that goes out, unchanged, once.

Asking a model "is this post correct?" gets you speed and a nice sentence, and it misses one-word changes. I wanted a check that names the slot that differs and refuses to publish anything it did not clear.

## Why the model reads and the code decides

I split the job in two. Amazon Nova 2 Lite does one thing: it splits each sentence into clauses and marks the parts of each one: the subject, the verb, the number, the date, the condition. It runs at temperature 0 [code: gateway/src/novaExtractor.ts:234]. A deterministic verifier, with no network and no model, then compares every marked fact with the approved sources, slot by slot [code: verifier/src/verify.ts]. A fact is CLEAR only when every slot matches an approved fact and nothing disagrees.

The rule that makes this safe is fail-closed: any text the model fails on gets an extraction the verifier rejects, so that text can only HOLD.

```ts
// gateway/src/novaExtractor.ts
function failClosed(text: string): Extraction {
  return { clauses: [{ clauseId: "unknown", sentenceId: "s", text, start: -1, end: -1 }] };
}
```

The tests check the same property from the outside. This one runs the public check with one source left unmarked:

```ts
// app-gen3/test/publicTry.test.ts
test("an unmarked source taints the check: HOLD, never CLEAR", async () => {
  const only = { "Hall B has 80 seats.": RECORDED["Hall B has 80 seats."] };
  const nova = { async prepare() { return new FixtureExtractor(only); } };
  const { screen } = await publicCheck("Hall B has 80 seats.", nova);
  assert.equal(screen.verdict, "HOLD");
});
```

Today the verifier suite has 5,894 tests with 0 failing; 102 known results are marked as expected, each with a one-line reason, and most of those are correct drafts the checker still holds [code: verifier/test/known.ts]. The gateway has 141 tests, the app 15, and the public check 9 [code: README.md].

## Architecture

![ClearToSay architecture on AWS](figure-1.png)

*Figure 1: ClearToSay as deployed. Nova marks the words; plain code in the checker decides; one gateway policy guards publishing.*

**AWS Amplify Gen 3** hosts the page and a small Node.js server under `/api`, and gives me managed sign-in and managed PostgreSQL with row level security (RLS) [code: app-gen3/amplify.jsonc (auth); app-gen3/migrations/20261214143000_create_team_tables.sql:61-63 (RLS)]. Each team's sources are visible only to its members, because the server reads them with the signed-in user's own JSON Web Token (JWT) and Postgres decides which rows exist for that user [code: app-gen3/server/server.ts].

**Amazon Bedrock** runs Amazon Nova 2 Lite through the global inference profile, called from Sydney. The Amplify integration is pinned to that one profile, so the app can call no other model [code: docs/app/APP-DEPLOY-1.md:17] [aws-doc: https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-2-lite.html, Regional Availability, read 25 December 2026].

**AWS Lambda** runs `cts-check`, which re-checks the exact text before a receipt exists, and writes a single-use receipt to **Amazon DynamoDB** only on CLEAR: a random 256-bit id bound to the SHA-256 of the text [code: gateway/src/checkTool.ts; verifier/src/receipt.ts:45; gateway/src/receiptStore.ts:87].

**Amazon Bedrock AgentCore Gateway** guards publishing. A Cedar policy in enforce mode permits the publish tool only after a CLEAR verification of the same receipt in the same session; everything else is denied by default [code: gateway/gateway/policy.cedar] [aws-doc: https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agentcore-cli-get-started.html, 5. Guard the tools, read 25 December 2026]. Three more Lambda functions verify the receipt, publish, and deliver to a shared synthetic test receiver.

## The core loop

1. The author pastes a draft and presses Check.
2. The server spends one check from the caller's quota before any model call [code: app-gen3/migrations/20261216091000_check_quota.sql].
3. Nova 2 Lite marks the draft and each approved source, all calls at once.
4. The verifier compares slot by slot and returns CLEAR or HOLD with a reason code such as `slot number` or `unknown word`.
5. The page shows each fact beside its source, with the differing number or word highlighted.
6. On CLEAR, Publish asks `cts-check` to re-check the exact text and mint a receipt.
7. The gateway checks the receipt under the Cedar policy, then `cts-publish` checks the text hash, marks the receipt used in one atomic write, and delivers once.

## Design decisions that mattered

**Typed slots, not word overlap.** Matching bags of words lets "Asha replaced Meena" match "Meena replaced Asha". Storing each sentence as typed slots with argument order does not [code: docs/verifier/VERIFIER-RULES.md]. The trade-off is coverage: long or complex sentences HOLD as `too_complex`.

**The model never gives the verdict.** I rejected asking Nova for CLEAR or HOLD directly. The comparison below is the reason.

**The receipt is bound to the text, not the session.** A receipt names a SHA-256 of the exact text, so editing "80" to "800" after the check is refused at publish time, even with a fresh receipt [code: app-gen3/proof/fr4-e2e.log].

**The database enforces the team boundary.** I did not filter by team in application code. Reading as the user under RLS means a second user read zero of the first user's rows, a cross-team write was refused, and a signed-out read was refused [code: docs/app/APP-DEPLOY-1.md].

**A public check with its own budget.** The "Try it now" box checks a visitor's draft against a fixed copy of the demo team, with 20 checks per visitor per day and 1,500 a month. That budget is separate from the signed-in quota, so a visitor can never spend a judge's checks, and publishing still needs sign-in [code: app-gen3/migrations/20261225090000_public_try_quota.sql].

## The hard part: what actually broke

**Gap 1: every date held, even the correct ones.**
- What I saw: live, every date, status and topic draft held with `malformed number` or `unparsed value`.
- Why: the prompt showed Nova a single example with a number, so Nova labelled every clause as a number fact with a `value` span.
- The fix: the prompt now lists each frame the verifier knows (count, date, status, topic list, role) with one of the verifier's own CLEAR fixtures as its example [code: docs/rounds/FIX-ROUND-1.md].

**Gap 2: a correct three-fact draft held 2 times in 5.**
- What I saw: "The meetup is on 23 January 2027. Hall B has 80 seats. Entry is free for students." sometimes held as `role span`.
- Why: Nova put the date at characters 17 to 33 in a 32-character clause. JavaScript's `slice()` clamps an end that runs past the string without complaint, so my span repair kept a broken span.
- The fix: the repair now rejects an end past the clause text instead of trusting the clamp. A test fails on the old file and passes on the new one [code: docs/rounds/FIX-ROUND-3.md].

**Gap 3: "free for students" held against "free for students".**
- What I saw: the correct draft "Entry is free for students." held as `slot context` in 6 of 8 runs.
- Why: Nova sometimes marked only "students" in the source but "for students" in the draft.
- The fix: a context span right after its preposition is widened to include it, on both sides [code: docs/rounds/FIX-ROUND-3.md].

**Gap 4: the red team found a false CLEAR.**
- What I saw: with two active sources, "Entry is free." and "Entry costs EUR 20.", the draft "Entry is free." cleared [code: docs/redteam/REDTEAM-39.md].
- Why: the conflict set was built only from facts with the same relation, so a free-entry fact never saw a price fact.
- The fix: free and priced entry are now exclusive values of one fact family, and the contradiction holds [code: docs/verifier/VERIFIER-REPORT-40.md].

**Gap 5: checks took 6 to 7 seconds.**
- What I saw: one check with five sources waited for six Nova calls in a row.
- The fix: the calls for one check run concurrently; a check now takes 1.4 to 3 seconds [code: docs/rounds/FIX-ROUND-3.md].

**Gap 6: the build crashed inside the adapter.**
- What I saw: the Amplify Node.js adapter's dependency tracing failed with `TypeError: Cannot mix BigInt and other types`.
- The fix: esbuild bundles the server into one file, the adapter packages a minimal folder with `--no-trace`, and I deploy with `--prebuilt`, because the bundle inlines the verifier and gateway packages that a cloud build of the app folder could not reach [code: docs/app/APP-DEPLOY-1.md].

## The aha moment

Thousands of local tests passed while the live model was marking every date as a number. My tests fed the verifier hand-written markings, so they tested my checker against my own idea of Nova, not against Nova. The moment I ran live Nova on real drafts, Gap 1 appeared in minutes. The second surprise was the comparison. On 20 plain drafts, Nova alone made no false CLEAR either; the code check held 2 correct drafts where Nova alone held 1 [code: compare/RESULT-1.md]. The difference only shows on hard cases. On the 112-case red-team set, Nova alone cleared 60 of 64 attacks and the code check cleared none, and with live Nova markings the code check held 17 of 48 correct posts [code: compare/RESULT-64.md]. That is the real trade: it fails closed, so a HOLD means "look again", not "wrong".

Was that just Nova? I ran the same 112 cases and prompt through Amazon Ergo 1.0, a reasoning model on Amazon Bedrock, as the only judge [code: compare/RESULT-64-ERGO.md]:

| Judge | Attacks called CLEAR (of 64) | Correct posts held (of 48) |
|---|---|---|
| Amazon Nova 2 Lite alone | 60 | 0 |
| Amazon Ergo 1.0 alone | 55 | 0 |
| Nova 2 Lite + the code check | 0 | 17 |

Ergo caught 5 more attacks than Nova, mostly doubled words such as "Hall Hall A", and held no correct post. Yet 54 attacks fooled both models. A different model moved the number a little; the code check took it to 0.

## Proof it's real

The end-to-end browser test runs against the live URL as a judge would. The last run, against deployment `w05x2ynigk` on 25 December 2026, passed 24 of 24 checks [code: app-gen3/proof/fr4-e2e.log]. An excerpt:

```text
PASS 03 try it now, signed out: a typed wrong number is HOLD with 120 and 80 marked
PASS 17 Publish: re-check, receipt, gateway and delivery all OK | ok,ok,ok,ok
PASS 19 same receipt again is refused: already_used by the verify check
PASS 20 edited text with a fresh receipt is refused: sha_mismatch by the publish check
24/24 passed in 61 s.
```

The verifier went through 39 rounds of hostile attack testing; round 38, run on fixed test markings rather than live Nova, recorded 0 false CLEAR across 64 attacks and 0 false HOLD on 48 correct posts [code: docs/redteam/REDTEAM-38.md].

## What's live

- The landing page, with "Try it now" for anyone and seven saved results that work without JavaScript.
- Sign-in, teams, approved sources and names, roles (only owners and admins edit sources), and checks.
- Publish once through AgentCore Gateway, with the two refusals a judge can run from the page.
- Quotas: 100 checks per account per day, 3,000 Nova calls a month for signed-in checks, and the separate public budget.

## Cost

I read the real use from Amazon CloudWatch and the prices from the AWS Price List. From 1 to 16 December 2026 the whole project made 384 Nova 2 Lite calls, with 116,059 input and 59,275 output tokens. At the Sydney prices of $0.00032 per 1,000 input tokens and $0.00263 per 1,000 output tokens, that is about $0.19, or about $0.0005 per call [code: app-gen3/proof/COST-1.md]. A signed-in check with five sources is six calls, an estimated $0.003; a public check is one call, because the sources' markings are cached for an hour. The caps hold Nova at about $1.50 a month for signed-in checks and about $0.75 for public ones, at that average. Hosting, sign-in and the database run on the Amplify Basic plan [author]; on 25 December the backend had used 2.33 of its 100 free BCU-hours for the month [aws-doc: https://aws.amazon.com/amplify/pricing/, read 25 December 2026]. I did not read Lambda, DynamoDB or Gateway costs from the bill.

**Who would pay.** I have not sold it. The cost side is what I can state: at $0.003 a check, a team that checks 300 posts a month spends under $1 on Nova. The users are teams whose posts carry facts under their name and whose mistakes are public: community groups, clubs, event organisers and small communications teams. What it needs before anyone pays is in the next section.

## What I learned, and what I'd do differently

- **Test against the live model in week one.** Hand-written markings tested my checker against my own idea of the model.
- **Let the model read, and let code decide.** The split gave me a reason code for every HOLD and a receipt only code can mint.
- **Measure against the model alone, and a second model.** Without the comparison I could not say what the code check adds; on easy drafts it adds less than I assumed, and Ergo did not close the gap.
- **Fail closed, then pay for it honestly.** Holding 17 of 48 correct posts is the price, and I say so on the page.
- **Bind the publish to the bytes.** A hash in the receipt makes "checked" and "published" the same text.

If I started again, I would build team roles, an invite flow and a separate destination per team before the publish gate. Today every team publishes to one shared synthetic test receiver, and the gate is only as useful as the place it posts to.

## A tip for builders

Store each approved sentence as typed slots and compare slot by slot. On Amplify Gen 3, read a team's data with the user's own token and let row level security decide membership; then a bug in your server code cannot show one team another team's sources.

## Try it

Open https://preview-h2hs--cleartosay.amplify.app, type "Hall B has 120 seats." under Try it now, and press Check draft: you get HOLD with 120 and 80 marked in about two seconds. Then tap "Correct fact" and check again for CLEAR with its source line. To run the tests:

```text
git clone https://github.com/logesh4v/cleartosay && cd cleartosay
cd verifier && npm test
```

ClearToSay checks a draft against the sources your team approved. It does not judge truth beyond them.

Built by S Logesh using Kiro.
