// Region and model pins for the ClearToSay app. The region matches the gateway
// and the Amplify backend (DECISION-GENERIC.md section 6.2). The Nova model id
// is re-exported from the gateway so there is one source of truth.
import { NOVA_MODEL_ID, NOVA_REGION } from "../../gateway/src/novaExtractor.ts";

export const CTS_REGION = "ap-southeast-2"; // Sydney
export { NOVA_MODEL_ID, NOVA_REGION };

// Sanity: the gateway's Nova region must be the app region. A mismatch is a
// configuration bug, not a runtime input.
export const REGION_OK = NOVA_REGION === CTS_REGION;
