// HMAC-SHA256 request signing shared by both directions of the n8n
// integration. Uses Web Crypto only, so it runs in the Convex runtime,
// in tests, and matches the Node code in the n8n workflows.
//
//   X-LendLoop-Timestamp: <unix seconds>
//   X-LendLoop-Signature: v1=<hex HMAC-SHA256(secret, "<timestamp>.<METHOD>.<path>.<body>")>
//
// Binding method and path stops a signed body from being replayed against
// another endpoint; the timestamp window limits replay of the same request.

export const SIGNATURE_HEADER = "x-lendloop-signature";
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const MAX_SKEW_SECONDS = 300;
export const MIN_SECRET_LENGTH = 32;

export type SignedRequest = {
  timestamp: string;
  method: string;
  path: string;
  body: string;
};

export type VerifyResult = { ok: true } | { ok: false; reason: "missing" | "malformed" | "stale" | "mismatch" };

const encoder = new TextEncoder();

export function canonicalString({ timestamp, method, path, body }: SignedRequest): string {
  return `${timestamp}.${method.toUpperCase()}.${path}.${body}`;
}

function importKey(secret: string, usage: "sign" | "verify"): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export async function signRequest(secret: string, request: SignedRequest): Promise<string> {
  const key = await importKey(secret, "sign");
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(canonicalString(request)));
  return `v1=${toHex(new Uint8Array(mac))}`;
}

export async function verifyRequest(
  secret: string,
  request: SignedRequest,
  signatureHeader: string | null,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<VerifyResult> {
  if (!signatureHeader || !request.timestamp) return { ok: false, reason: "missing" };
  if (!/^\d{1,12}$/.test(request.timestamp)) return { ok: false, reason: "malformed" };
  if (Math.abs(nowSeconds - Number(request.timestamp)) > MAX_SKEW_SECONDS) {
    return { ok: false, reason: "stale" };
  }
  const match = /^v1=([0-9a-f]{64})$/.exec(signatureHeader.trim());
  if (!match) return { ok: false, reason: "malformed" };

  // crypto.subtle.verify compares in constant time.
  const key = await importKey(secret, "verify");
  const valid = await crypto.subtle.verify("HMAC", key, fromHex(match[1]), encoder.encode(canonicalString(request)));
  return valid ? { ok: true } : { ok: false, reason: "mismatch" };
}

/** Reads a signing secret from the environment and refuses weak or missing ones. */
export function requireSecret(name: string): string {
  const value = process.env[name];
  if (!value || value.length < MIN_SECRET_LENGTH) {
    throw new Error(`${name} is not set or shorter than ${MIN_SECRET_LENGTH} characters`);
  }
  return value;
}
