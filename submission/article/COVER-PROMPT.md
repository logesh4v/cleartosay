# Cover image prompt (Builder Center, 16:9)

Matches the author's earlier Builder Center covers ("Too Big for My Mac", "4 Models. 5 Real Coding Tasks."): deep indigo-to-violet background, bold white title on the left, outlined pill tags, neon-glow illustration on the right, Kiro ghost mascot.

## Prompt

```
Wide 16:9 blog cover, 1672x941. Modern flat 3D illustration with soft neon glow, clean and premium.

Background: smooth gradient from deep navy-indigo (#0f0a2e) on the left to rich violet (#5b21b6) on the right, a soft purple light wave along the bottom edge, subtle glow, no clutter.

Left side, text only, left-aligned, generous margin:
- Title in very bold white rounded sans-serif, two lines: "Wrong Number?" then "HOLD."  The word "HOLD." in warm orange-red neon.
- Subtitle below in light lavender, medium weight: "ClearToSay checks every fact before you post"
- Small grey-lavender line below: "Built on AWS Amplify Gen 3"
- Three pill-shaped tags with thin glowing violet-pink outline and white text: "AWS Amplify Gen 3", "Amazon Nova", "AgentCore Gateway"

Right side illustration:
- A glowing rounded card like a social media draft post. Inside, large text "Hall B · 120 seats" where "120" is circled and highlighted in red-orange with a small warning triangle.
- Next to it, a second glowing card labelled "Approved source" showing "80 seats" with a small green check, connected to the draft card by a thin dotted neon line, the "80" highlighted in green.
- Between the cards and the bottom-right, a translucent glowing shield-shaped gate. A warm orange glowing path runs from the draft card into the gate. Out of the gate come two small badges: a red-orange "HOLD" badge (bright, active) and a dim green "CLEAR" badge (waiting).
- A cute white-lavender ghost mascot with big black oval eyes and a happy smile, sitting at the lower right of the cards, holding a magnifying glass up to the "120", curious expression.
- Three small neon rounded-square icon tiles floating above, linked by thin glowing lines: a document with a check mark, a padlock, a small coin stack.

Style: crisp vector-like 3D, soft rim light, neon cyan, violet, pink and orange accents, high contrast, readable at thumbnail size. Spell every word exactly as written. No AWS or Amazon logos, no brand marks, no extra text, no watermark, no people, no photorealism.
```

## If the text comes out misspelled

Generate the same prompt with the whole "Left side" block replaced by "Left 55% empty dark gradient for text", then add the title, subtitle and pills yourself in Canva or Keynote (white, bold, rounded sans-serif such as Poppins or Inter).

## Ready-made cover

`cover.png` (1672x941) is drawn from `cover/cover.html` and rendered with `cover/render.mjs` (Playwright), so every word is spelled right. Use it as is, or generate a new one with the prompt above.
