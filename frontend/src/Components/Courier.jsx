// What the courier reported about a parcel: the words for managers and shoppers, and the timeline.

// [event, what the manager reads, what the shopper reads, Pathao's name for it (what the simulator sends)]
export const COURIER_EVENTS = [
  ["picked_up", "Picked up", "The courier picked up your parcel", "order.picked"],
  ["in_transit", "In transit", "Your parcel is on its way", "order.in-transit"],
  ["out_for_delivery", "At hub / out for delivery", "Near you, out for delivery soon", "order.assigned-for-delivery"],
  ["delivered", "Delivered", "Delivered", "order.delivered"],
  ["partial_delivery", "Partial delivery", "Only part of your order was delivered. We will contact you.", "order.partial-delivery"],
  ["on_hold", "On hold", "Delivery is on hold for now", "order.on-hold"],
  ["delivery_failed", "Delivery failed", "The courier could not deliver it. We will contact you.", "order.delivery-failed"],
  ["returned", "Returned", "The parcel is coming back to our shop. We will contact you.", "order.returned"],
];
const TROUBLE = ["partial_delivery", "on_hold", "delivery_failed", "returned"];
export const eventLabel = (event, shopper) => COURIER_EVENTS.find(([key]) => key === event)?.[shopper ? 2 : 1] || event;

// the same rule as the dashboard count on the server (backend/src/stats.ts)
export const needsAttention = ({ courier, status, returnedAt }) =>
  !returnedAt && (courier?.event === "returned" || (status !== "delivered" && TROUBLE.includes(courier?.event)));

const when = (at) => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" });

/** Newest first. Managers also see where each update came from. */
export const SOURCE = { pathao: "from Pathao", simulated: "SIMULATION", test: "SANDBOX TEST" };
export const pretend = (courier) => (courier?.timeline?.at(-1)?.source ?? "pathao") !== "pathao";

export function Timeline({ courier, shopper = false }) {
  if (!courier?.timeline?.length) return null;
  return (
    <ol aria-label="Parcel timeline" className="space-y-2 text-sm">
      {[...courier.timeline].reverse().map((e, i) => (
        <li key={`${e.at}${e.event}`} className="flex gap-2">
          <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${TROUBLE.includes(e.event) ? "bg-red-500" : i ? "bg-ink/20" : "bg-wine"}`} />
          <span className="min-w-0 flex-1">
            <span className={`block ${i ? "" : "font-semibold"}`}>{eventLabel(e.event, shopper)}</span>
            <span className="block text-xs text-ink/60">{when(e.at)}{!shopper && ` · ${SOURCE[e.source]}`}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
