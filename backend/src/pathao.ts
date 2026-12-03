// The Pathao courier merchant API. Configured only through PATHAO_* in the environment, read on every call.
// Nothing here is ever logged, and no error carries a request body, token or password.

const NAMES = ["PATHAO_BASE_URL", "PATHAO_CLIENT_ID", "PATHAO_CLIENT_SECRET", "PATHAO_USERNAME", "PATHAO_PASSWORD", "PATHAO_STORE_ID"] as const;
// the sandbox takes about 20 seconds to answer
export const settings = { timeoutMs: 60_000 };

export function status() {
  const missing = NAMES.filter((n) => !process.env[n]?.trim());
  return { enabled: !missing.length, sandbox: /sandbox/i.test(process.env.PATHAO_BASE_URL || ""), missing };
}

/** `unknown`: the request may have reached Pathao and done its work, so it must not simply be sent again. */
export class PathaoError extends Error {
  constructor(message: string, readonly unknown = false, readonly code = 0) { super(message); }
}

// answers that mean "refused, nothing was made". Anything else (409, 5xx, silence, nonsense) proves nothing.
const REFUSED = [400, 401, 403, 404, 422, 429];
const NEVER_SENT = ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"];

async function request(path: string, init: { method?: string; body?: object; token?: string }): Promise<any> {
  let res: Response;
  let data: any;
  try {
    res = await fetch(process.env.PATHAO_BASE_URL!.replace(/\/+$/, "") + path, {
      method: init.method ?? "GET",
      headers: { accept: "application/json", "content-type": "application/json", ...(init.token && { authorization: `Bearer ${init.token}` }) },
      body: init.body && JSON.stringify(init.body),
      redirect: "error",
      signal: AbortSignal.timeout(settings.timeoutMs),
    });
    data = await res.json().catch(() => null);
  } catch (err: any) {
    const sent = !NEVER_SENT.includes(err?.cause?.code);
    throw new PathaoError(err?.name === "TimeoutError" ? "Pathao did not answer in time" : "Could not reach Pathao", sent);
  }
  if (res.ok && data) return data;
  // "errors" is an object of lists, or sometimes just the message again as text
  const errors = data?.errors ?? {};
  const details = typeof errors === "string" ? errors : Object.values(errors).flat().join(" ");
  const said = String(data?.message ?? "");
  const message = [said, details.toLowerCase() === said.toLowerCase() ? "" : details].filter(Boolean).join(" ") || `Pathao answered ${res.status}`;
  throw new PathaoError(String(message).slice(0, 500), !REFUSED.includes(res.status), res.status);
}

// ponytail: the token lives in memory; a restart or a second API container just signs in again.
let token: { key: string; access: string; refresh?: string; until: number } | null = null;
let signingIn: Promise<string> | null = null;

async function signIn(): Promise<string> {
  const env = process.env;
  const key = [env.PATHAO_BASE_URL, env.PATHAO_CLIENT_ID, env.PATHAO_USERNAME].join("|");
  if (token?.key === key && Date.now() < token.until) return token.access;
  const client = { client_id: env.PATHAO_CLIENT_ID, client_secret: env.PATHAO_CLIENT_SECRET };
  const issue = (body: object) => request("/aladdin/api/v1/issue-token", { method: "POST", body: { ...client, ...body } });
  let data: any;
  if (token?.key === key && token.refresh) data = await issue({ grant_type: "refresh_token", refresh_token: token.refresh }).catch(() => null);
  data ??= await issue({ grant_type: "password", username: env.PATHAO_USERNAME, password: env.PATHAO_PASSWORD });
  if (typeof data?.access_token !== "string") throw new PathaoError("Pathao gave no access token");
  token = { key, access: data.access_token, refresh: data.refresh_token, until: Date.now() + (Number(data.expires_in) || 3600) * 1000 - 60_000 };
  return token.access;
}

/** One signed call. A token Pathao no longer accepts is renewed once (a 401 means nothing was done). */
async function call(path: string, init: { method?: string; body?: object } = {}, retry = true): Promise<any> {
  let access: string;
  try {
    access = await (signingIn ??= signIn().finally(() => (signingIn = null)));
  } catch (err) {
    // the real request never left, whatever went wrong while signing in
    throw new PathaoError(`Pathao sign-in failed: ${(err as Error).message}`);
  }
  try {
    return await request(path, { ...init, token: access });
  } catch (err) {
    if (!retry || (err as PathaoError).code !== 401) throw err;
    if (token) token.until = 0;
    return call(path, init, false);
  }
}

export interface Parcel {
  merchant_order_id: string; recipient_name: string; recipient_phone: string; recipient_address: string;
  delivery_type: 48 | 12; item_quantity: number; item_weight: number; item_description?: string; special_instruction?: string; amount_to_collect: number;
}

export async function createParcel(parcel: Parcel) {
  const { data } = await call("/aladdin/api/v1/orders", { method: "POST", body: { store_id: Number(process.env.PATHAO_STORE_ID), item_type: 2, ...parcel } });
  if (!data?.consignment_id) throw new PathaoError("Pathao answered without a consignment id", true);
  return { consignmentId: String(data.consignment_id), status: String(data.order_status || "Pending"), fee: Number(data.delivery_fee) || 0 };
}

/** The merchant's pickup stores, for finding PATHAO_STORE_ID. */
export async function stores(): Promise<{ id: number; name: string; active: boolean }[]> {
  const { data } = await call("/aladdin/api/v1/stores");
  return (data?.data ?? []).map((s: any) => ({ id: Number(s.store_id), name: String(s.store_name), active: Boolean(s.is_active) }));
}

export async function parcelInfo(consignmentId: string) {
  const { data } = await call(`/aladdin/api/v1/orders/${encodeURIComponent(consignmentId)}/info`);
  if (!data?.order_status) throw new PathaoError("Pathao answered without a status");
  return { status: String(data.order_status), invoiceId: data.invoice_id ? String(data.invoice_id) : undefined, merchantOrderId: data.merchant_order_id ? String(data.merchant_order_id) : undefined };
}
