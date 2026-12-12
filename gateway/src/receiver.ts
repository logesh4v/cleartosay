// The destination channel: a small Lambda behind a function URL that logs each
// delivery with its receipt id, so a demo can show "nothing arrived" (no log
// line) versus "arrived once" (exactly one log line per CLEAR publish).
// The log line is the evidence; it records no secret.

export interface DeliveryRecord {
  event: "delivery";
  receiptId: string;
  channel: string;
  chars: number; // length of the delivered text, not the text itself
  at: string; // ISO-8601
}

export function toDeliveryRecord(
  body: { receiptId?: unknown; channel?: unknown; text?: unknown },
  nowIso: string,
): DeliveryRecord {
  return {
    event: "delivery",
    receiptId: typeof body.receiptId === "string" ? body.receiptId : "unknown",
    channel: typeof body.channel === "string" ? body.channel : "unknown",
    chars: typeof body.text === "string" ? body.text.length : 0,
    at: nowIso,
  };
}

// Lambda function URL handler. Parses the JSON body, logs one delivery record,
// returns 200. A malformed body still logs an "unknown" record and returns 200
// so the sender is not told anything about the receiver's internals.
export async function handler(event: { body?: string | null }): Promise<{ statusCode: number; body: string }> {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = event.body ? (JSON.parse(event.body) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }
  const record = toDeliveryRecord(parsed, new Date().toISOString());
  console.log(JSON.stringify(record));
  return { statusCode: 200, body: JSON.stringify({ received: true, receiptId: record.receiptId }) };
}
