// Node entry that wires the LIVE Nova path, so the whole live graph (gateway
// NovaExtractor + verifier + team store + publish seam) is proven to resolve
// and bundle. It is not a deployable server by itself; the deployed app runs
// these calls from Amplify Data-backed routes. `npm run build` bundles this
// file for node (with @aws-sdk marked external), which fails on any unresolved
// import, so the wiring is checked without a deploy and without the SDK
// installed.

import { createExtractor } from "./extractorPort.ts";
import { runCheck } from "./verifyService.ts";
import { TeamStore } from "./teamStore.ts";
import { UnwiredPublishPort } from "./publishPort.ts";
import { buildScreen, unknownTeamScreen } from "./screen.ts";
import { CTS_REGION, REGION_OK } from "./config.ts";
import { demoTeams } from "./fixtures/demo.ts";

export async function checkForTeam(orgId: string, draft: string) {
  const store = new TeamStore(demoTeams);
  // The live Nova boundary (Bedrock Converse). No call is made here; this only
  // proves the live extractor wires through the same port the fixture uses.
  const extractor = createExtractor({ mode: "live", nova: { region: CTS_REGION } });
  const checked = await runCheck({ orgId, draft }, store, extractor);
  if ("error" in checked) return unknownTeamScreen();
  return buildScreen(checked);
}

export const publish = new UnwiredPublishPort();
export { REGION_OK };
