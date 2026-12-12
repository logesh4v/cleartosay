// The destination channel: a small Lambda behind an AWS_IAM function URL that
// logs each delivery with its receipt id, so a demo can show "nothing arrived"
// (no delivery line) versus "arrived once" (exactly one delivery line per CLEAR
// publish). The log line is the evidence; it records no secret.
//
// The function URL is AWS_IAM, so AWS rejects any unsigned or wrongly-signed
// request with 403 before this handler runs. The handler additionally rejects a
// malformed body with 400 and logs it as a REJECTION, never as a delivery, so a
// garbage POST can never be counted as a gated publish (B4).

export interface DeliveryRecord {
  event: "delivery";
  receiptId: string;
  channel: string;
  chars: number; // length of the delivered text, not the text itself
  at: string; // ISO-8601
}

export interface ParsedBody {
  ok: boolean;
  record?: DeliveryRecord;
}

// A well-formed body is a JSON object with a non-empty string receiptId. Any
// other shape is rejected. channel/text are optional metadata for the log line.
export function parseDeliveryBody(raw: string | null | undefined, nowIso: string): ParsedBody {
  let parsed: unknown;
  try {
    parsed = raw ? JSON.parse(raw) : undefined;
  } catch {
    return { ok: false };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false };
  const b = parsed as Record<string, unknown>;
  if (typeof b.receiptId !== "string" || b.receiptId.length === 0) return { ok: false };
  return {
    ok: true,
    record: {
      event: "delivery",
      receiptId: b.receiptId,
      channel: typeof b.channel === "string" ? b.channel : "unknown",
      chars: typeof b.text === "string" ? b.text.length : 0,
      at: nowIso,
    },
  };
}

// Lambda function URL handler. A valid body logs one delivery record and
// returns 200; a malformed body logs a rejection and returns 400.
export async function handler(event: { body?: string | null }): Promise<{ statusCode: number; body: string }> {
  const parsed = parseDeliveryBody(event?.body, new Date().toISOString());
  if (!parsed.ok || !parsed.record) {
    console.log(JSON.stringify({ event: "rejected", reason: "malformed_body", at: new Date().toISOString() }));
    return { statusCode: 400, body: JSON.stringify({ received: false, reason: "malformed_body" }) };
  }
  console.log(JSON.stringify(parsed.record));
  return { statusCode: 200, body: JSON.stringify({ received: true, receiptId: parsed.record.receiptId }) };
}
