// SigV4 signing for the publish Lambda's POST to the AWS_IAM-protected receiver
// function URL (B4). A Lambda function URL with AuthType AWS_IAM authorizes the
// caller by SigV4 for service "lambda"; an unsigned request is rejected with
// 403 by AWS before the handler runs. This module is imported dynamically from
// webhookClient.ts only inside the deployed delivery path, so the local tests
// (which never deliver) load neither this module nor the AWS SDK.
//
// [UNVERIFIED] The signed delivery is exercised live at the D5 deploy test; it
// is not run under `node --test`.

import { SignatureV4 } from "@smithy/signature-v4";
import { HttpRequest } from "@smithy/protocol-http";
import { Sha256 } from "@aws-crypto/sha256-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

// Returns the signed headers to attach to the HTTPS POST. region is the
// receiver's Region (ap-southeast-2); the Lambda execution role's credentials
// are resolved from the standard provider chain (env/role on Lambda).
export async function signLambdaUrlPost(
  u: URL,
  body: string,
  region: string,
): Promise<Record<string, string>> {
  const signer = new SignatureV4({
    service: "lambda",
    region,
    credentials: fromNodeProviderChain(),
    sha256: Sha256,
  });
  const req = new HttpRequest({
    method: "POST",
    protocol: u.protocol,
    hostname: u.hostname,
    path: u.pathname + (u.search ?? ""),
    headers: {
      host: u.hostname,
      "content-type": "application/json",
    },
    body,
  });
  const signed = await signer.sign(req);
  return signed.headers as Record<string, string>;
}
