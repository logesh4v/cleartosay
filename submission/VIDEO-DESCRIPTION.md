<!-- Paste the text below the line as the YouTube (or Vimeo) description. The first line must stay
#AWSAmplifyCompetition (competition rule). Replace [LINK: article] once the Builder Center article is published. -->

---

#AWSAmplifyCompetition

ClearToSay, built for the AWS Amplify Your Ideas Competition. It checks every fact in a team's post against the sources the team approved, before anyone posts it: CLEAR with the source line behind each fact, or HOLD with the exact part that does not match. Only a CLEAR post can be published, once, with the exact text that was checked.

Live app: https://preview-h2hs--cleartosay.amplify.app
Code: https://github.com/logesh4v/cleartosay
Article: [LINK: article]

Chapters
0:00 Friday night: 120 seats or 80?
0:18 What ClearToSay does
0:35 The live app: Check finds the wrong number
0:59 Fix it, check again: CLEAR
1:10 Publish once through AgentCore Gateway
1:29 Publish again, or change 80 to 800: refused
1:45 The key idea: Nova marks, code decides
2:04 64 tricky drafts: 60 vs 0, and the trade-off
2:21 Built on AWS Amplify Gen 3, try it
What you see: a synthetic scenario (Meena, the club and its 4,000 members are made up) and the live app on AWS Amplify Gen 3, recorded in real time with a synthetic test team. The account email is blurred. Nothing in the app footage is sped up.

Built with AWS Amplify Gen 3 (hosting, managed sign-in, Postgres with row level security, Sydney), Amazon Nova 2 Lite on Amazon Bedrock, AWS Lambda, Amazon DynamoDB and Amazon Bedrock AgentCore Gateway with a Cedar policy. Narration: Amazon Polly (Arjun, generative voice).

Test numbers: on 64 attack drafts that double or drop one word, Amazon Nova 2 Lite alone said CLEAR to 60, and Nova with the code check to 0. With live Nova markings the code check held 17 of 48 correct posts (one pass, 23 Dec 2026; compare/RESULT-64.md in the repository). A second model, Amazon Ergo 1.0, as the only judge on the same cases said CLEAR to 55 of 64 (25 Dec 2026; compare/RESULT-64-ERGO.md).

Credits
Music: "Dreamer" by Kevin MacLeod (incompetech.com). Licensed under Creative Commons: By Attribution 4.0 License. http://creativecommons.org/licenses/by/4.0/
Photo: "Reading mail at night" by Jay Wennington (Unsplash), CC0, via Wikimedia Commons: https://commons.wikimedia.org/wiki/File:Reading_mail_at_night_(Unsplash).jpg
Photo: "Open Seating" by Phil Roeder, CC BY 2.0 (https://creativecommons.org/licenses/by/2.0/), via Wikimedia Commons: https://commons.wikimedia.org/wiki/File:Open_Seating_(16614957680).jpg
Photo: "Hong Kong Palace Museum HKJC Auditorium" by LAMBGRABUSAM 73820T ONFAT, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/), via Wikimedia Commons, blurred and darkened: https://commons.wikimedia.org/wiki/File:HK_YTM_Kln_West_%E8%A5%BF%E4%B9%9D%E9%BE%8D%E6%96%87%E5%8C%96%E5%8D%80_WKCD_HKPM_%E9%A6%99%E6%B8%AF%E6%95%85%E5%AE%AE%E6%96%87%E5%8C%96%E5%8D%9A%E7%89%A9%E9%A4%A8_Hong_Kong_Palace_Museum_%E8%B3%BD%E9%A6%AC%E6%9C%83%E6%BC%94%E8%AC%9B%E5%BB%B3_HKJC_Auditorium_red_seats_n_interior_design_July_2022_Px3_07.jpg
