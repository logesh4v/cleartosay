// The app side of a publish, run by the Amplify Gen 3 server function (never
// the browser). Two steps:
//
//  1. requestReceipt: invoke the production cts-check Lambda with the draft and
//     the user's Data API JWT. cts-check loads the bound team under the user's
//     RLS, runs Nova + the verifier, and writes a receipt only on CLEAR.
//  2. publishWithReceipt: as the single Cedar-named principal
//     (assumed-role/cts-agent-invoker), call the AgentCore Gateway's
//     get_verification then publish_post in ONE policy session. Cedar permits
//     publish only after a CLEAR verify for the same receipt id; the publish
//     Lambda then checks the text hash and marks the receipt used atomically.
//
// Nothing here decides a verdict: every answer is read from cts-check or the
// gateway, and each refusal is reported with the layer that made it. The pure
// flow takes injected transports (tested offline); makeAwsTransports holds the
// only AWS calls (SigV4 over HTTPS, credentials from the compute role).

import { randomUUID } from "node:crypto";

export const VERIFY_TOOL = "ctsVerify___get_verification";
export const PUBLISH_TOOL = "ctsPublish___publish_post";

export interface CheckReply {
  verdict: "CLEAR" | "HOLD";
  receiptId?: string;
  reason?: string;
}

export interface Transports {
  invokeCheck(payload: { draft: string; userToken: string; appTeamId: string }): Promise<unknown>;
  callTool(sessionId: string, name: string, args: Record<string, string>): Promise<unknown>;
  newSessionId?: () => string;
}

export type Layer = "cts-check verifier" | "gateway policy (Cedar)" | "verify check" | "publish check" | "error";

export interface PublishOutcome {
  published: boolean;
  delivered?: boolean;
  deliveryId?: string;
  receiptId: string;
  reason?: string;
  layer?: Layer; // set on a refusal
}

const RECEIPT = /^[0-9a-f]{64}$/;

export async function requestReceipt(t: Transports, draft: string, userToken: string, appTeamId: string): Promise<CheckReply> {
  const r = (await t.invokeCheck({ draft, userToken, appTeamId })) as Record<string, unknown> | null;
  if (r && r.verdict === "CLEAR" && typeof r.receiptId === "string" && RECEIPT.test(r.receiptId)) {
    return { verdict: "CLEAR", receiptId: r.receiptId };
  }
  return { verdict: "HOLD", reason: r && typeof r.reason === "string" ? r.reason : "check_failed" };
}

// A gateway JSON-RPC reply is either { error } (the policy engine or the
// gateway refused) or { result: { content: [{ text: "<tool JSON>" }] } }.
function toolResult(reply: unknown): { denied?: string; body?: Record<string, unknown> } {
  const r = (reply ?? {}) as Record<string, any>;
  if (r.error) return { denied: String(r.error.message ?? r.error.code ?? "denied") };
  const text = r.result?.content?.[0]?.text;
  if (typeof text !== "string") return { denied: "no tool result" };
  try {
    const body = JSON.parse(text);
    return body && typeof body === "object" ? { body } : { denied: "bad tool result" };
  } catch {
    return { denied: "bad tool result" };
  }
}

function deniedLayer(message: string): Layer {
  return /policy enforcement/i.test(message) ? "gateway policy (Cedar)" : "error";
}

export async function publishWithReceipt(t: Transports, receiptId: string, text: string): Promise<PublishOutcome> {
  if (!RECEIPT.test(receiptId)) return { published: false, receiptId, reason: "bad_receipt_id", layer: "verify check" };
  const session = (t.newSessionId ?? randomUUID)();
  const v = toolResult(await t.callTool(session, VERIFY_TOOL, { receiptId }));
  if (v.denied) return { published: false, receiptId, reason: v.denied, layer: deniedLayer(v.denied) };
  if (v.body!.verdict !== "CLEAR") {
    return { published: false, receiptId, reason: String(v.body!.reason ?? "hold"), layer: "verify check" };
  }
  const p = toolResult(await t.callTool(session, PUBLISH_TOOL, { receiptId, text }));
  if (p.denied) return { published: false, receiptId, reason: p.denied, layer: deniedLayer(p.denied) };
  const b = p.body!;
  if (b.published === true) {
    return { published: true, delivered: b.delivered === true, deliveryId: typeof b.deliveryId === "string" ? b.deliveryId : undefined, receiptId };
  }
  return { published: false, receiptId, reason: String(b.reason ?? "refused"), layer: "publish check" };
}

export interface AwsPublishConfig {
  region: string; // ap-southeast-2
  checkFunction: string; // cts-check
  invokerRoleArn: string; // arn:aws:iam::<acct>:role/cts-agent-invoker
  gatewayUrl: string; // https://<gateway-id>.gateway.bedrock-agentcore.<region>.amazonaws.com/mcp
}

// The AWS calls. The compute role's own credentials invoke cts-check; the
// gateway is called as cts-agent-invoker (STS AssumeRole from the compute
// role). SDK modules load lazily so the offline tests never import them.
export async function makeAwsTransports(cfg: AwsPublishConfig): Promise<Transports> {
  const [{ SignatureV4 }, { HttpRequest }, { Sha256 }, { fromNodeProviderChain, fromTemporaryCredentials }] = await Promise.all([
    import("@smithy/signature-v4"),
    import("@smithy/protocol-http"),
    import("@aws-crypto/sha256-js"),
    import("@aws-sdk/credential-providers"),
  ]);
  const own = fromNodeProviderChain();
  const invoker = fromTemporaryCredentials({
    masterCredentials: own,
    params: { RoleArn: cfg.invokerRoleArn, RoleSessionName: "cleartosay-app", DurationSeconds: 900 },
    clientConfig: { region: cfg.region },
  });

  async function signedPost(url: URL, service: string, creds: typeof own, body: string, extra: Record<string, string>) {
    const signer = new SignatureV4({ service, region: cfg.region, credentials: creds, sha256: Sha256 });
    const req = new HttpRequest({
      method: "POST",
      protocol: url.protocol,
      hostname: url.hostname,
      path: url.pathname,
      headers: { host: url.hostname, "content-type": "application/json", ...extra },
      body,
    });
    const signed = await signer.sign(req);
    const res = await fetch(url, { method: "POST", headers: signed.headers as Record<string, string>, body });
    return { res, text: await res.text() };
  }

  return {
    async invokeCheck(payload) {
      const url = new URL(`https://lambda.${cfg.region}.amazonaws.com/2015-03-31/functions/${encodeURIComponent(cfg.checkFunction)}/invocations`);
      const { res, text } = await signedPost(url, "lambda", own, JSON.stringify(payload), {});
      if (!res.ok || res.headers.get("x-amz-function-error")) {
        throw new Error(`cts-check invoke: HTTP ${res.status} ${res.headers.get("x-amz-function-error") ?? ""} ${text.slice(0, 200)}`);
      }
      return JSON.parse(text);
    },
    async callTool(sessionId, name, args) {
      const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
      const { res, text } = await signedPost(new URL(cfg.gatewayUrl), "bedrock-agentcore", invoker, body, {
        accept: "application/json, text/event-stream",
        "x-amzn-bedrock-agentcore-policy-session-id": sessionId,
      });
      // The gateway may answer as an SSE stream; take the JSON of its data line.
      const json = text.trim().startsWith("{") ? text : (text.split("\n").find((l) => l.startsWith("data:")) ?? "").slice(5);
      try {
        return JSON.parse(json);
      } catch {
        throw new Error(`gateway ${name}: HTTP ${res.status} ${text.slice(0, 200)}`);
      }
    },
  };
}
