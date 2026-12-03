// TEST ONLY. A pretend Pathao on 127.0.0.1 with made-up sign-in details, for the backend tests and the browser journeys.
import { once } from "node:events";
import http from "node:http";
import type { AddressInfo } from "node:net";

export async function fakePathao() {
  const state = {
    mode: "ok" as "ok" | "reject" | "hang" | "error",
    delayMs: 0,
    signIns: [] as string[], // grant types
    parcels: [] as any[],
    valid: new Set<string>(),
    status: "Pending",
  };
  let n = 0;
  const server = http.createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = text ? JSON.parse(text) : {};
    const send = (code: number, data: object) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(data));
    const path = req.url!.replace("/courier-api-sandbox", "");
    if (path === "/aladdin/api/v1/issue-token") {
      if (body.client_secret !== "fake-secret") return send(401, { message: "Wrong client" });
      state.signIns.push(body.grant_type);
      const access = `token-${++n}`;
      state.valid.add(access);
      return send(200, { access_token: access, refresh_token: "again", expires_in: 3600 });
    }
    if (!state.valid.has(String(req.headers.authorization).replace("Bearer ", ""))) return send(401, { message: "Unauthorized" });
    if (path === "/aladdin/api/v1/orders" && req.method === "POST") {
      if (state.mode === "reject") return send(422, { message: "Please fix the given errors", type: "error", code: 422, errors: { recipient_phone: ["The phone number is blocked."] } });
      if (state.mode === "error") return send(500, { message: "Server error" });
      const parcel = { ...body, consignment_id: `DL0412${String(state.parcels.length + 1).padStart(4, "0")}` };
      state.parcels.push(parcel);
      if (state.mode === "hang") return; // made, but the answer never arrives
      await new Promise((r) => setTimeout(r, state.delayMs));
      return send(200, { message: "Order Created Successfully", type: "success", code: 200, data: { consignment_id: parcel.consignment_id, merchant_order_id: body.merchant_order_id, order_status: "Pending", delivery_fee: 70 } });
    }
    if (path === "/aladdin/api/v1/stores") return send(200, { type: "success", code: 200, data: { data: [{ store_id: 42, store_name: "Fake Store", is_active: 1 }] } });
    const info = path.match(/^\/aladdin\/api\/v1\/orders\/([^/]+)\/info$/);
    const parcel = info && state.parcels.find((p) => p.consignment_id === info[1]);
    if (!parcel) return send(404, { message: "Not found" });
    send(200, { type: "success", code: 200, data: { consignment_id: parcel.consignment_id, merchant_order_id: parcel.merchant_order_id, order_status: state.status, invoice_id: null } });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/courier-api-sandbox`;
  return {
    state,
    url,
    env: { PATHAO_BASE_URL: url, PATHAO_CLIENT_ID: "fake-client", PATHAO_CLIENT_SECRET: "fake-secret", PATHAO_USERNAME: "shop@fake.test", PATHAO_PASSWORD: "fake-password", PATHAO_STORE_ID: "42" },
    reset() { Object.assign(state, { mode: "ok", delayMs: 0, status: "Pending" }); state.parcels.length = state.signIns.length = 0; },
    close() { server.closeAllConnections(); server.close(); },
  };
}
