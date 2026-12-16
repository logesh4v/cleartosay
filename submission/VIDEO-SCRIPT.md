<!--
Draft. Refreshed in FIX-ROUND-1 (item it_19765f3e, 2026-12-16). House style:
amplify-your-ideas/VIDEO-STYLE.md (open on the problem, real app pixels, honest aha,
AWS services near the end, strong close card). Every number cites its source file.
The app story names only Amazon Nova. Narration pace: 150 words per minute.
-->

# ClearToSay demo video script (under 3:00)

**Narration: count with `sed -n '/^## Full narration/,$p' submission/VIDEO-SCRIPT.md | tail -n +2 | wc -w`
(FIX-ROUND-1 count: 305 words, about 2:02 at 150 wpm). Planned runtime 2:40, under the 3:00 cap.**
On-screen holds are short (about 38 s in total) and each one shows a result the viewer reads.

Video description, first line: `#AWSAmplifyCompetition` then "ClearToSay, built for the AWS
Amplify Your Ideas Competition."

Format: 1920x1080, 30 fps. One dark theme, one accent colour. Amazon Polly neural voice Kajal
(en-IN), pre-rendered to MP3. Burned-in lower-third captions on every line. Real app screen
capture of the live URL, signed in as the judge demo account (synthetic team, label it on screen).

## Shot list

| Time | Dur | On screen | Narration (spoken) | Source |
|---|---|---|---|---|
| 0:00-0:14 | 14s | Phone shot: a post composer showing "4,000 members" and a poster "Hall B, 120 seats". Beside it, a venue email "the hall holds 80." Caption: "A wrong fact, about to reach 4,000 people." Corner tag: "Synthetic scenario". | "It is Friday night. Meena is ten minutes from sending one post to four thousand members. The poster says Hall B, one hundred and twenty seats. The venue's email says the hall holds eighty." | DECISION-GENERIC.md section 2 |
| 0:14-0:26 | 12s | Title card **ClearToSay**, "clear to say, or hold, and why". Line under it: "Built for the AWS Amplify Your Ideas Competition". | "This is ClearToSay, built for the AWS Amplify Your Ideas Competition. It checks every fact in a post against the sources your team approved, and gives one answer: clear to say, or hold, and why." | - |
| 0:26-0:56 | 30s | Live app, URL bar visible (preview-h2hs--cleartosay.amplify.app). Team "Cloud Club - Build Day 2027" with five approved sources. Draft "Hall B has 80 seats." -> Check -> **CLEAR** with the source line. Caption: "Live on AWS Amplify. Synthetic test team." | "Here is the real app, live on AWS Amplify. The team has five approved sources, like Hall B has eighty seats. Meena pastes her line and presses Check. ClearToSay returns CLEAR, and shows the source line behind it." | app-gen3/proof/fr1-publish-public.log (CLEAR); compare/RESULT-1.md (C3) |
| 0:56-1:22 | 26s | Draft changed to "Hall B has 120 seats." -> **HOLD**, reason "slot number", draft and source quoted side by side. Then "The meetup is on 24 January 2027." -> **HOLD**, "slot date". | "Now the real draft: Hall B has one hundred and twenty seats. HOLD, and the reason is the number. She tries a wrong date, the twenty-fourth instead of the twenty-third. HOLD again, and the reason is the date. No rewrite, no guessing." | compare/RESULT-1.md (W1, W2) |
| 1:22-1:52 | 30s | Back to the CLEAR draft -> **Publish** -> "Published once" (caption: "delivered to a shared synthetic test receiver"). Cut to the receiver log with one delivery line. Then the terminal proof log (fr1-publish-public.log) with two lines highlighted: `already_used` and `sha_mismatch`. Caption: "Refusals shown through the API the button calls." | "Only a clear post can be published. Meena presses Publish. The server checks the exact text again, and the post is delivered once. Try to reuse that receipt, and it is refused as already used. Change eighty to eight hundred after the check, and it is refused again, because the text no longer matches the receipt." | app-gen3/proof/fr1-publish-public.log, fr1-publish-receiver.log (1 line) |
| 1:52-2:14 | 22s | Diagram: Amazon Nova "marks the words", plain code "decides", receipt -> AgentCore Gateway (Cedar policy, enforce) -> receiver. | "Here is the design. Amazon Nova only marks the words. Plain code makes the decision, so HOLD is the safe default. A clear result mints a single-use receipt for that exact text, and Amazon Bedrock AgentCore Gateway, with an enforced Cedar policy, publishes only after that receipt checks out." | GATEWAY-LIVE-1.md; GATEWAY-REVIEW-8.md line 66 |
| 2:14-2:30 | 16s | Numbers card: "39 attack rounds. Round 38: 0 false CLEAR in 64 attacks." "20 labelled drafts: 0 false CLEAR." Services list: AWS Amplify Gen 3 (Sydney), managed Postgres with row level security, sign-in, Amazon Nova 2 Lite on Amazon Bedrock, AgentCore Gateway. | "The checker went through thirty-nine rounds of attack testing, with zero false clears in round thirty-eight. It runs on AWS Amplify Gen 3 in Sydney, with managed Postgres, row level security, sign-in and Amazon Nova 2 Lite." | REDTEAM-38.md line 7; compare/RESULT-1.md |
| 2:30-2:40 | 10s | Close card: **ClearToSay**, "clear to say, or hold, and why", the URL, `#AWSAmplifyCompetition`. | "ClearToSay. Clear to say, or hold, and why. Try it at the link below." | - |

## Honesty notes (keep on screen)

- The demo team, Meena, the 4,000 members and the club meetup are synthetic. Label the account "test account,
  seeded data".
- Record the Publish beat in a browser on the live URL. Earlier publish proofs went through the
  same API the button calls; the button itself has not yet been recorded in a browser.
- The 20-draft comparison showed no false CLEAR for Nova alone either. The video says only
  "0 false CLEAR" for the code check and does not claim the model alone is worse.

## Full narration

It is Friday night. Meena is ten minutes from sending one post to four thousand members. The poster says Hall B, one hundred and twenty seats. The venue's email says the hall holds eighty.

This is ClearToSay, built for the AWS Amplify Your Ideas Competition. It checks every fact in a post against the sources your team approved, and gives one answer: clear to say, or hold, and why.

Here is the real app, live on AWS Amplify. The team has five approved sources, like Hall B has eighty seats. Meena pastes her line and presses Check. ClearToSay returns CLEAR, and shows the source line behind it.

Now the real draft: Hall B has one hundred and twenty seats. HOLD, and the reason is the number. She tries a wrong date, the twenty-fourth instead of the twenty-third. HOLD again, and the reason is the date. No rewrite, no guessing.

Only a clear post can be published. Meena presses Publish. The server checks the exact text again, and the post is delivered once. Try to reuse that receipt, and it is refused as already used. Change eighty to eight hundred after the check, and it is refused again, because the text no longer matches the receipt.

Here is the design. Amazon Nova only marks the words. Plain code makes the decision, so HOLD is the safe default. A clear result mints a single-use receipt for that exact text, and Amazon Bedrock AgentCore Gateway, with an enforced Cedar policy, publishes only after that receipt checks out.

The checker went through thirty-nine rounds of attack testing, with zero false clears in round thirty-eight. It runs on AWS Amplify Gen 3 in Sydney, with managed Postgres, row level security, sign-in and Amazon Nova 2 Lite.

ClearToSay. Clear to say, or hold, and why. Try it at the link below.
