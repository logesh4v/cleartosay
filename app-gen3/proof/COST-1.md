# COST-1: measured Nova use and its price (read 2026-12-16 08:50 IST)

## Nova 2 Lite use, 1 to 16 December 2026 (CloudWatch, ap-southeast-2)

```
aws cloudwatch get-metric-statistics --namespace AWS/Bedrock --metric-name <M> \
  --dimensions Name=ModelId,Value=global.amazon.nova-2-lite-v1:0 \
  --start-time 2026-12-01T00:00:00Z --end-time 2026-12-16T03:20:00Z --period 1296000 --statistics Sum
Invocations      49.0  335.0     -> 384 calls
InputTokenCount  7713.0 108346.0 -> 116,059 tokens
OutputTokenCount 7218.0 52057.0  -> 59,275 tokens
```

These cover every build, test, proof, comparison and judge call made so far.

## Price (AWS Price List API, read the same day)

```
aws pricing get-products --service-code AmazonBedrock --region us-east-1 \
  --filters Type=TERM_MATCH,Field=regionCode,Value=ap-southeast-2
APS2-Nova2.0Lite-input-tokens-cross-region-global   $0.00032 per 1K tokens
APS2-Nova2.0Lite-output-tokens-cross-region-global  $0.00263 per 1K tokens
```

## Arithmetic

- Input: 116.059 x 0.00032 = $0.037. Output: 59.275 x 0.00263 = $0.156. Total about **$0.19**
  for 384 calls, about **$0.0005 per call**.
- One Check sends one Nova call per distinct text: the draft plus each approved source
  (`gateway/src/novaExtractor.ts` `prepare`). With the demo team's 5 sources that is 6 calls, so
  an estimated **$0.003 per Check**. Publish re-checks the text, so a Check then Publish is about
  $0.006. This is an estimate from the average call above, not a per-request bill.
- The monthly app cap of 3,000 Nova calls (README, "Limits for judges") bounds Nova at about
  $1.50 a month at this average.

## Not measured here

- Amplify hosting, compute, database and sign-in: the Basic plan is assumed, not read from the
  console (owner's screenshot step).
- Lambda, DynamoDB and AgentCore Gateway calls: a few dozen per proof run; APP-PUBLISH-1.md
  section 4 estimates fractions of a cent. Not read from Cost Explorer.
