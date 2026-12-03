// Our own invoice, after the receipt design of the owner's invoice app. Printing and PDF use the browser's
// own print (so Bangla is shaped correctly); a copy of the paper sits directly under <body> for that.
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MdImage, MdPictureAsPdf, MdPrint, MdReceiptLong } from "react-icons/md";
import Dialog from "../../../Components/Dialog";
import { orderDate, useOrderItems } from "../../../Components/OrderCard";
import { failed } from "../../../Components/notify";
import { finalPrice, money } from "../../../Components/ui";
import { Sandbox } from "./ParcelSheet";

const SHOP = { name: "All About Craft BD", address: "Khilgaon, Dhaka, Bangladesh", phones: "+880 1332-043604, +880 1771-503121", web: "facebook.com/AllaboutcraftBD" };
const taka = (n) => Math.round(n).toLocaleString("en-IN");

export const invoiceNumber = (order) => `INV-${String(order.orderId).toUpperCase()}`;

function Paper({ order, items, total, fee }) {
  const paid = Number(order.paid) || 0;
  const row = (label, value, strong) => <p className={`flex justify-between gap-2 ${strong ? "font-extrabold" : "font-semibold"}`}><span>{label}</span><span className="tabular-nums">{value}</span></p>;
  return (
    <div className="inv">
      <header className="inv-head">
        <p className="font-display text-[1.6em] font-extrabold leading-tight">{SHOP.name}</p>
        <p className="font-semibold">{SHOP.address}</p>
        <p className="font-bold">Phone: {SHOP.phones}</p>
      </header>
      <p className="inv-rule py-1.5 text-center font-extrabold uppercase tracking-[0.15em]">Invoice</p>
      {order.courier?.sandbox && <p className="inv-rule py-1 text-center font-extrabold">SANDBOX TEST, NOT A REAL PARCEL</p>}
      <div className="inv-rule flex justify-between gap-2 py-2">
        <p><b className="block uppercase">Invoice No.</b>{invoiceNumber(order)}</p>
        <p className="text-right"><b className="block uppercase">Date</b>{orderDate(order)}</p>
      </div>
      <div className="inv-rule space-y-0.5 break-words py-2">
        <p className="font-extrabold uppercase">Billed to</p>
        <p>Name: {order.name}</p>
        <p>Phone: {order.phone}</p>
        <p>Address: {order.address}</p>
      </div>
      {order.courier?.consignmentId && <p className="inv-rule break-all py-2"><b className="uppercase">Pathao consignment: </b><b>{order.courier.consignmentId}</b></p>}
      <table className="w-full border-collapse">
        <thead>
          <tr className="inv-rule text-left uppercase"><th className="py-1.5">Item</th><th className="px-1 text-center">Qty</th><th className="px-1 text-right">Rate</th><th className="text-right">Total</th></tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i._id} className="break-inside-avoid align-top">
              <td className="break-words py-1 leading-snug [overflow-wrap:anywhere]">{i.name}</td>
              <td className="px-1 py-1 text-center tabular-nums">{i.orderedQuantity}</td>
              <td className="px-1 py-1 text-right tabular-nums">{taka(finalPrice(i))}</td>
              <td className="py-1 text-right tabular-nums">{taka(finalPrice(i) * i.orderedQuantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="break-inside-avoid">
        <div className="inv-top space-y-1 py-2">
          {row("Subtotal", money(total - fee))}
          {row("Delivery charge", money(fee))}
          {row("Total", money(total), true)}
          {row("Paid", money(paid))}
        </div>
        <p className="flex items-center justify-between gap-2 border border-dashed border-black px-2.5 py-2 font-display text-[1.25em] font-extrabold">
          <span>Due (cash to collect)</span><span className="text-[1.15em] tabular-nums">{money(Math.max(0, total - paid))}</span>
        </p>
        <footer className="space-y-1 pt-2.5 text-center font-bold">
          <p lang="bn">আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!</p>
          <p>{SHOP.web}</p>
        </footer>
      </div>
    </div>
  );
}

export default function Invoice({ order, onClose }) {
  const { items, sum, fee } = useOrderItems(order);
  const preview = useRef(null);
  const copy = useRef(null);
  const page = useRef(null);
  const [busy, setBusy] = useState(false);
  const file = `${invoiceNumber(order)}`;
  const paper = items && <Paper order={order} items={items} total={sum} fee={fee} />;

  const print = (size) => {
    copy.current.dataset.paper = size;
    // a thermal roll has no page length: make the page as long as the receipt
    page.current.textContent = size === "a4" ? "@page { size: A4; margin: 12mm }"
      : `@page { size: 80mm ${Math.ceil((copy.current.querySelector(".inv").offsetHeight * 25.4) / 96) + 6}mm; margin: 0 }`;
    const title = document.title;
    document.title = file; // the suggested PDF file name
    window.addEventListener("afterprint", () => (document.title = title), { once: true });
    window.print();
  };

  const image = async () => {
    setBusy(true);
    try {
      const { default: domtoimage } = await import("dom-to-image-more"); // only fetched when asked for
      await document.fonts.ready;
      const blob = await domtoimage.toBlob(preview.current, { bgcolor: "#ffffff", scale: 3 });
      const png = new File([blob], `${file}.png`, { type: "image/png" });
      if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [png] })) {
        try {
          return await navigator.share({ files: [png], title: file });
        } catch (err) {
          if (err.name === "AbortError") return; // closed the share sheet
        }
      }
      const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(png), download: png.name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } catch (err) {
      failed(err, "Could not make the image.");
    } finally {
      setBusy(false);
    }
  };

  const button = (label, Icon, onClick, className = "btn-line") => (
    <button type="button" className={`${className} px-3 text-sm`} disabled={!items || busy} onClick={onClick}><Icon aria-hidden="true" className="text-xl" />{label}</button>
  );

  return (
    <>
      <Dialog title="Invoice" onClose={onClose}>
        <Sandbox show={order.courier?.sandbox} />
        <div className="mx-auto mt-2 max-w-[360px] overflow-hidden rounded-2xl ring-1 ring-ink/15">
          <div ref={preview} className="bg-white p-3">{paper || <p className="h-60 animate-pulse bg-mist" />}</div>
        </div>
        <p className="mt-2 text-center text-xs text-ink/60">For a PDF, press Save PDF and choose &quot;Save as PDF&quot; in the print window.</p>
        <div className="sticky bottom-0 -mx-5 mt-2 !mb-[calc(-1.25rem-env(safe-area-inset-bottom))] grid grid-cols-2 gap-2 border-t border-ink/10 bg-surface px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
          {button("Print 80mm", MdReceiptLong, () => print("80mm"), "btn-wine")}
          {button("Print A4", MdPrint, () => print("a4"), "btn-wine")}
          {button(busy ? "Making..." : "Save image", MdImage, image)}
          {button("Save PDF", MdPictureAsPdf, () => print("a4"))}
        </div>
      </Dialog>
      {createPortal(<div ref={copy} className="print-root" data-paper="a4" aria-hidden="true"><style ref={page} />{paper}</div>, document.body)}
    </>
  );
}
