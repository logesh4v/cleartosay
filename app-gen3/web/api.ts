// Backend access for the page: the Amplify Gen 3 client (managed sign-in and
// the Data API under row level security) and this app's own /api routes. The
// page holds no AWS keys and never decides a verdict.

import { createClient } from "@aws-amplifygen3/backend-client-js";

export type Backend = ReturnType<typeof createClient>;
let backend: Backend | null = null;

export class ApiError extends Error {
  constructor(public status: number, message: string, public quota?: string) {
    super(message);
  }
}

// The browser client, created once from /api/config (backend URL and
// publishable key, both meant for clients). null when the server is unreachable.
export async function getBackend(): Promise<Backend | null> {
  if (backend) return backend;
  try {
    const r = await fetch("/api/config", { cache: "no-store" });
    if (!r.ok) return null;
    const cfg = await r.json();
    if (typeof cfg.backendUrl !== "string" || typeof cfg.publishableKey !== "string") return null;
    backend = createClient(cfg.backendUrl, cfg.publishableKey);
    return backend;
  } catch {
    return null;
  }
}

export function client(): Backend {
  if (!backend) throw new ApiError(0, "The app is not connected yet. Reload the page.");
  return backend;
}

export interface SessionUser { id: string; email: string }

export async function currentUser(): Promise<SessionUser | null> {
  const b = await getBackend();
  if (!b) return null;
  try {
    const { data } = await b.auth.getSession();
    const u = data?.session?.user as { id?: string; email?: string } | undefined;
    return u?.id ? { id: u.id, email: u.email ?? "" } : null;
  } catch {
    return null;
  }
}

async function token(): Promise<string | null> {
  try {
    const { data } = await client().auth.getSession();
    return data?.session?.access_token ?? null;
  } catch {
    return null;
  }
}

// Called when the server says the session is gone (401).
let onSignedOut: (msg: string) => void = () => {};
export function setSignedOutHandler(f: (msg: string) => void): void {
  onSignedOut = f;
}

export async function api<T = any>(path: string, body: unknown): Promise<T> {
  const jwt = await token();
  if (!jwt) {
    onSignedOut("Your session ended. Sign in again.");
    throw new ApiError(401, "Your session ended. Sign in again.");
  }
  let r: Response;
  try {
    r = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${jwt}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) {
    onSignedOut("Your session ended. Sign in again.");
    throw new ApiError(401, "Your session ended. Sign in again.");
  }
  if (!r.ok) throw new ApiError(r.status, typeof j.error === "string" ? j.error : `The server answered HTTP ${r.status}.`, j.quota);
  return j as T;
}

export function authError(e: { code?: string; status?: number; message?: string }): string {
  if (e.status === 0) return "Can't reach the sign-in service. Try again.";
  if (e.code === "INVALID_EMAIL_OR_PASSWORD") return "Wrong email or password.";
  if (e.code === "PASSWORD_TOO_SHORT") return "The password is too short.";
  if (e.status === 429) return "Too many attempts. Wait a minute and try again.";
  if ((e.status ?? 0) >= 500) return "The sign-in service is not answering. It may be waking up; try again in a minute.";
  return "Sign-in failed. Check the email and password.";
}

export const short = (s: string | undefined, n = 8): string => (s ? `${s.slice(0, n)}…` : "");
