import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import { MdChevronRight } from "react-icons/md";
import { IoSearch } from "react-icons/io5";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import { A } from "../../../Hooks/useManager";
import { Chip, Empty, PageHead, Spinner, money } from "../../../Components/ui";

const PERIODS = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"]];
const TODO = [
  ["pending", "New orders to confirm", `${A}/orders?status=pending`],
  ["confirmed", "Confirmed, to send", `${A}/orders?status=confirmed`],
  // courier (Pathao, Steadfast) delivery status belongs with this one when it is added
  ["onTheWay", "On the way", `${A}/orders?status=on%20the%20way`],
  ["soldOut", "Products with sold out items", `${A}/allProducts?stock=out`],
  ["lowStock", "Products running low", `${A}/allProducts?stock=low`],
];
// 2026-03-09 as "9 Mar"
const short = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function Overview() {
  const axiosPublic = useAxiosPublic();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const period = PERIODS.some(([k]) => k === params.get("period")) ? params.get("period") : "today";
  const { data, isError, refetch } = useQuery({
    queryKey: ["stats", period],
    queryFn: async () => (await axiosPublic.get(`/admin/stats?period=${period}`)).data,
    staleTime: 0,
  });

  const find = (e) => {
    e.preventDefault();
    navigate(`${A}/allProducts?q=${encodeURIComponent(new FormData(e.target).get("q").trim())}`);
  };

  return (
    <>
      <Helmet><title>All About Craft BD | Dashboard</title></Helmet>
      <PageHead title="Dashboard" />
      <div className="space-y-6">
        <form onSubmit={find} role="search" className="flex gap-2">
          <label className="relative block min-w-0 flex-1">
            <IoSearch aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/45" />
            <input name="q" type="search" enterKeyHint="search" placeholder="Find a product" aria-label="Find a product to update" className="field w-full rounded-full pl-11" />
          </label>
          <button type="submit" className="btn-wine shrink-0 px-4">Update stock</button>
        </form>

        {isError && <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 p-4"><p>Could not load the figures.</p><button type="button" className="btn-line" onClick={() => refetch()}>Try again</button></div>}
        {!data ? !isError && <Spinner /> : (
          <>
            <section aria-labelledby="todo">
              <h2 id="todo" className="mb-2 text-lg font-bold">To do now</h2>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {TODO.map(([key, label, to]) => (
                  <li key={key}>
                    <Link to={to} className="card flex min-h-16 items-center gap-3 px-4 py-2 active:bg-wine-tint">
                      <span className={`min-w-10 font-display text-2xl font-extrabold tabular-nums ${data.todo[key] ? "text-wine" : "text-ink/35"}`}>{data.todo[key]}</span>
                      <span className="min-w-0 flex-1 font-semibold">{label}</span>
                      <MdChevronRight aria-hidden="true" className="shrink-0 text-2xl text-ink/40" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="sales" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="sales" className="text-lg font-bold">Sales</h2>
                <div className="flex gap-2" role="group" aria-label="Period">
                  {PERIODS.map(([key, label]) => <Chip key={key} active={period === key} onClick={() => setParams({ period: key }, { replace: true })}>{label}</Chip>)}
                </div>
              </div>
              <p className="text-sm text-ink/60">{data.from === data.to ? short(data.to) : `${short(data.from)} to ${short(data.to)}`}, Dhaka time. Orders count on the day they were placed.</p>
              {(data.skipped.orders > 0 || data.skipped.lines > 0) && (
                <p role="note" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  Some old order data is damaged: {plural(data.skipped.orders, "order")} could not be valued and {data.skipped.orders === 1 ? "is" : "are"} left out of the money figures; {plural(data.skipped.lines, "order line")} not counted.
                </p>
              )}
              <dl className="grid grid-cols-2 gap-2 xl:grid-cols-3">
                <Figure wide label="Delivered sales" value={money(data.delivered.value)} note={`${plural(data.delivered.orders, "delivered order")}, items only`} />
                <Figure label="Orders placed value" value={money(data.placed.value)} note="items only, any status" />
                <Figure label="Orders" value={data.placed.orders} note="placed" />
                <Figure label="Average order" value={money(data.placed.average)} note="items only" />
                <Figure label="Delivery fees" value={money(data.placed.deliveryFees)} note={`${money(data.delivered.deliveryFees)} on delivered orders`} />
                <Figure wide label="Estimated profit" value={money(data.profit.estimate)}
                  note={`From ${plural(data.profit.lines, "delivered line")} with a known cost, at today's cost prices. ${plural(data.profit.linesWithoutCost, "line")} without a cost ${data.profit.linesWithoutCost === 1 ? "is" : "are"} not included.`} />
              </dl>
              {data.days.length > 1 && <Chart days={data.days} />}
            </section>

            <section aria-labelledby="best">
              <h2 id="best" className="mb-2 text-lg font-bold">Best selling</h2>
              {data.best.length ? (
                <ol className="card divide-y divide-ink/10">
                  {data.best.map((b) => (
                    <li key={b.name} className="flex min-h-12 items-center gap-3 px-4 py-2">
                      <span className="min-w-0 flex-1 break-words font-semibold">{b.name}</span>
                      <span className="shrink-0 text-sm text-ink/60">{b.quantity} sold</span>
                      <span className="w-20 shrink-0 text-right font-semibold">{money(b.value)}</span>
                    </li>
                  ))}
                </ol>
              ) : <Empty title="No sales in this period" text="" action="" />}
            </section>
          </>
        )}
      </div>
    </>
  );
}

function Figure({ label, value, note, wide }) {
  return (
    <div className={`card p-4 ${wide ? "col-span-2 xl:col-span-1" : ""}`}>
      <dt className="text-sm font-semibold text-ink/60">{label}</dt>
      <dd className="font-display text-2xl font-extrabold tabular-nums">{value}</dd>
      <dd className="text-xs text-ink/60">{note}</dd>
    </div>
  );
}

// Bars by day: the whole bar is what was ordered, the dark part what has been delivered.
function Chart({ days }) {
  const top = Math.max(1, ...days.map((d) => d.value));
  const height = (n) => `${(n / top) * 100}%`;
  return (
    <figure className="card p-4">
      <figcaption className="mb-2 text-sm font-semibold">Sales by day <span className="font-normal text-ink/60">(light: ordered, dark: delivered; tallest {money(top)})</span></figcaption>
      <div aria-hidden="true" className="flex h-32 items-end gap-px sm:gap-1">
        {days.map((d) => (
          <div key={d.day} title={`${short(d.day)}: ${money(d.value)}`} className="relative h-full min-w-0 flex-1">
            <span className="absolute inset-x-0 bottom-0 rounded-t bg-wine/25" style={{ height: height(d.value), minHeight: 2 }} />
            <span className="absolute inset-x-0 bottom-0 rounded-t bg-wine" style={{ height: height(d.delivered) }} />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1 flex justify-between text-xs text-ink/60"><span>{short(days[0].day)}</span><span>{short(days.at(-1).day)}</span></div>
      <details>
        <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold">Numbers by day</summary>
        <table className="w-full text-right text-sm tabular-nums">
          <thead><tr><th scope="col" className="text-left">Day</th><th scope="col">Orders</th><th scope="col">Ordered</th><th scope="col">Delivered</th></tr></thead>
          <tbody>
            {days.map((d) => <tr key={d.day} className="border-t border-ink/10"><th scope="row" className="py-1.5 text-left font-normal">{short(d.day)}</th><td>{d.orders}</td><td>{money(d.value)}</td><td>{money(d.delivered)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
