# ClearToSay demo video script, v2 (2:46)

The spoken text and the caption phrases live in `video/v2/script.json`; this page is the readable
version with the source of every claim. Narration: Amazon Polly, voice Arjun (en-IN), generative
engine, rate 88%. The voice matches the owner's sample video "Ezhuthu" (closest of 12 Polly voices
by spectral distance and pitch; see VIDEO-REPORT-2.md). Structure follows the owner's two sample
videos: a cold open on real photos with big numbers (Ezhuthu), then the live product end to end
with short captions and slow camera moves (Skill DNA), an honest trade-off, the AWS services on one
diagram, and a close card with credits.

| Time | Scene | Narration | Source |
|---|---|---|---|
| 0:00 | Night, a laptop (photo). "Friday · 9:50 pm. One post. 4,000 members." Tag: synthetic scenario | It's Friday night, and Meena is about to post to four thousand club members. | Synthetic persona, DECISION-GENERIC.md section 2 |
| 0:06 | Empty seats (photo). Cards: the poster 120 ≠ the venue's email 80 | The poster says Hall B has a hundred and twenty seats. The venue's email says eighty. | Same |
| 0:13 | Seat map: 80 seats fill, 40 people left standing | Post that, and forty people turn up with nowhere to sit. | 120 − 80 |
| 0:18 | Title card | This is ClearToSay, built for the AWS Amplify Your Ideas Competition. | Competition rule: verbal mention |
| 0:25 | The live landing page | It checks every fact against the sources your team approved, and gives one answer: clear to say, or hold, and why. | The live page |
| 0:35 | Live app, signed in, real time | Here's the live app, signed in to a made-up demo team. The team approved five sources. One says Hall B has eighty seats. | Demo team (submission/JUDGE-ACCESS.md, owner only) |
| 0:46 | The post is pasted, Check | Meena pastes her post and presses Check. A couple of seconds later, it's a hold. | Recorded wait: 2.4 s |
| 0:52 | HOLD card, 120 and 80 ringed, the date shown as matched | The date matches. The seat count doesn't, and it shows exactly where. | Real result |
| 0:59 | 120 → 80, Check again | She fixes the number and checks again. Now it's clear, with a source line behind every fact. | Real result |
| 1:10 | Publish: four steps light up | Only a clear post can be published. The server re-checks the exact text and mints a single-use receipt. Then Amazon Bedrock AgentCore Gateway checks that receipt under a Cedar policy, and the post goes out once. | Real publish, one delivery to the shared synthetic test receiver |
| 1:29 | Try to break it | Publish again, and it's refused. Change eighty to eight hundred after the check, and it's refused again. The text no longer matches its receipt. | Real refusals: `already_used` (verify check), `sha_mismatch` (publish check) |
| 1:45 | Explainer card | Here's the key idea. Amazon Nova marks each part of the post: who, what, how many, which date. Then plain code makes the call, slot by slot. A wrong guess from the model causes a hold, never a false clear. | VERIFIER-RULES.md; README |
| 2:04 | Dot grids | On sixty-four tricky drafts that double or drop one word, Nova alone called sixty of them clear. With the code check, zero. The trade-off: it held seventeen of forty-eight correct posts for a second look. | compare/RESULT-64.md, run 2 (23 Dec 2026) |
| 2:21 | Architecture | It runs on AWS Amplify Gen three, in Sydney. The database itself keeps each team to its own sources. And each check costs a fraction of a cent. | APP-DEPLOY-1.md; migrations (RLS); app-gen3/proof/COST-1.md (about $0.003 per check, estimate) |
| 2:35 | Close card with URL, #AWSAmplifyCompetition and credits | ClearToSay. Clear to say, or hold, and why. Try it at the link below. | - |

On screen, never spoken: "Synthetic scenario" on the cold open; "Real time · synthetic team · email
blurred" on the app footage; photo credits on each photo; the full credits on the close card.
