<!--
Draft. Refreshed in FIX-ROUND-1 (item it_19765f3e, 2026-12-16). The body carries no internal
file names; every number is tied to a source file in the source map below. Never names the
Kiro Crew review models; the app story names only Amazon Nova. Before publishing, replace the
repo paths with links into the public repo.

Source map (claim -> file):
- 4,000 members, poster 120 seats, venue 80: DECISION-GENERIC.md section 2
- 256-bit receipt id, SHA-256 of the text, atomic single use: GATEWAY-PREP.md; gateway/src/checkTool.ts
- Cedar permits publish only after a CLEAR verify for the same receipt: GATEWAY-REVIEW-8.md line 66; GATEWAY-LIVE-1.md
- Live publish run (one delivery, already_used, sha_mismatch, unknown_team for a non-member,
  no_receipt, a second fresh team CLEAR): app-gen3/proof/fr1-publish-public.log,
  app-gen3/proof/fr1-publish-receiver.log (2026-12-16 08:03 IST)
- RLS: second user saw 0 rows, WRITE_CONFLICT, 42501, 401: APP-DEPLOY-1.md test table
- Nova 2 Lite pinned profile: APP-DEPLOY-1.md, GEN3-NOTES.md
- 39 rounds; round 38 0 false CLEAR / 64 attacks, 0 false HOLD / 48: REDTEAM-38.md line 7
- Round 39 false CLEAR "Entry is free." closed; 5,894 tests, 5,787 pass, 107 known: REDTEAM-39.md line 9; VERIFIER-REPORT-40.md line 47
- Gateway 137 tests pass: FIX-ROUND-1.md (npm test in gateway/)
- 20-draft comparison, 0/0 false CLEAR, 1 vs 2 false HOLD: compare/RESULT-1.md, compare/results-1.jsonl
- Nova prompt lesson (every date HOLD before the frame list): FIX-ROUND-1.md step 2; commit 0fab888
- Agent Toolkit skill used for the Gen 3 path: GEN3-NOTES.md

Word count: run `sed -n '/^\*Written for/,$p' submission/ARTICLE-DRAFT.md | wc -w` (body from the
"Written for" line to the end).
-->

# ClearToSay: clear to say, or hold, and why

*Written for the AWS Amplify Your Ideas Competition. Category: #commercial-potential.*

## A wrong fact about to reach 4,000 people

Meena runs communications for a community study group as a volunteer. On a Friday evening she is ten minutes from scheduling a post to 4,000 members. The poster says "Hall B, 120 seats." The venue's email from Tuesday says the hall holds 80. If the wrong number goes out under the group's name, people turn up for a hall that cannot hold them, and the correction costs more trust than the first post.

Meena wants one answer she can defend before she presses send: clear to say, or hold, and why. Any team that publishes facts under its own name has this problem, from user groups and college clubs to maintainers writing release notes.

## How it works

A team admin pastes the approved sources: "Hall B has 80 seats.", "The meetup is on 23 January 2027.", "Entry is free for students." An author pastes a draft and presses Check.

Amazon Nova 2 Lite does one job. It splits the draft into clauses and marks the parts of each one: the subject, the verb, the number, the date, the condition. Plain code then compares every marked fact with the approved sources, slot by slot. A fact is CLEAR only when every slot matches an approved fact and nothing disagrees. Anything the code cannot read or match is HOLD, with the reason named: slot number, slot date, weekday mismatch, unknown word. A wrong marking from the model can only cause a HOLD.

## Publishing only what was checked

A CLEAR draft gets a single-use receipt: a random 256-bit id bound to the SHA-256 of that exact text. Publishing goes through Amazon Bedrock AgentCore Gateway, where a Cedar policy in enforce mode permits the publish tool only after a CLEAR verification of the same receipt in the same session. The publish function checks the text hash again and marks the receipt used in one atomic write before it delivers.

This is live. In a run from the public URL with a freshly created team, a CLEAR post reached the receiver exactly once. Reusing the receipt was refused as already used. Changing "80" to "800" after the check was refused on the hash. A user who is not a member of the team got HOLD and no receipt, and a made-up receipt was refused. A second user created their own team in the app and got a CLEAR receipt for it, so any team works without configuration.

## Built on AWS Amplify Gen 3

The app runs on AWS Amplify Gen 3 in Sydney: hosting, managed sign-in and managed PostgreSQL with row level security under one CLI. Each team's rows are visible only to its members. In the live check a second user read zero of the first user's rows, a cross-team write was refused, and a signed-out read was refused. The Bedrock integration is pinned to the Nova 2 Lite inference profile, so the app can call no other model. I followed the AWS Agent Toolkit Amplify skill for the Gen 3 commands and config.

## What testing found

The verifier went through 39 rounds of hostile attack testing. Round 38 recorded 0 false CLEARs across 64 attacks and 0 false HOLDs on 48 correct posts. Round 39 found one false CLEAR, "Entry is free." clearing against two conflicting sources, and that is closed. The suite runs 5,894 tests, with 107 known failures kept as records of settled cases. The gateway suite has 137 tests, all passing.

I also measured the model alone against the model plus the code check, on 20 labelled drafts for a college cloud club meetup. On these plain drafts, Nova alone made no false CLEAR, and neither did the code check. The code check held 2 correct drafts and Nova alone held 1. The difference is in what you get back: the code names the exact slot for each HOLD, and only its CLEAR can mint a receipt.

## The lesson

Live testing found what unit tests missed. At first every date draft held, even a correct one. The prompt showed Nova a single example with a number, so Nova labelled every date as a number. Giving Nova the verifier's own clause shapes, one example each, fixed it: dates, free entry and topic lists now clear when they match and hold when they do not. A tip for anyone building a checker: store each approved sentence as typed slots and compare slot by slot. Matching bags of words lets "Asha replaced Meena" match "Meena replaced Asha"; typed facts with argument order do not.

ClearToSay checks a draft against the sources your team approved. It does not judge truth beyond them.
