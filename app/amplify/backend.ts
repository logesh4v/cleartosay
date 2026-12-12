import { defineBackend } from "@aws-amplify/backend";
import { auth } from "./auth/resource.ts";
import { data } from "./data/resource.ts";

// ClearToSay Amplify Gen 2 backend. Region is pinned to ap-southeast-2
// (Sydney) in amplify_outputs/config at deploy time; the app's own config
// constant is ../src/config.ts (CTS_REGION = "ap-southeast-2"), which also
// pins the Nova model id the gateway NovaExtractor uses.
//
// NOT deployed by this build item. See APP-BUILD-1.md "Deploy steps for later".
export const backend = defineBackend({
  auth,
  data,
});
