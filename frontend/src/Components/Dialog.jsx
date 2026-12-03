import { useEffect, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "react-hot-toast";
import { IoIosClose } from "react-icons/io";

// The phone's Back button closes the top popup instead of leaving the page: each open popup adds a history
// entry with the same address. The router must never see those entries come and go (it would reset a pending
// "leave without saving?"), so their popstate events are handled here first and stopped.
const open = new Map(); // id -> { href, close }
const ours = []; // what to do after a history.back() that a popup asked for itself
const stack = () => window.history.state?.dialogs || [];
const stepBack = (then) => { ours.push(then); window.history.back(); };
window.addEventListener("popstate", (e) => {
  const now = stack();
  const gone = [...open].filter(([id]) => !now.includes(id));
  if (ours.length) {
    e.stopImmediatePropagation();
    ours.shift()();
  } else if (gone.length && gone.every(([, d]) => d.href === window.location.href)) {
    e.stopImmediatePropagation();
    gone.forEach(([id, d]) => { open.delete(id); d.close(); });
  } else if (now.length && !open.has(now.at(-1))) {
    // an entry left behind by a popup that closed because the page changed: step over it
    e.stopImmediatePropagation();
    window.history.back();
  }
}, true);

function useBackToClose(ref, onClose) {
  const id = useRef(`${Date.now()}-${Math.random()}`).current;
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    if (!stack().includes(id)) window.history.pushState({ ...window.history.state, dialogs: [...stack(), id] }, "");
    open.set(id, { href: window.location.href, close: () => ref.current?.close() });
    return () => {
      mounted.current = false;
      // removed without being closed (the page took it away): drop its history entry
      setTimeout(() => {
        if (mounted.current || !open.delete(id)) return;
        if (stack().at(-1) === id) stepBack(() => {});
      });
    };
  }, [id, ref]);

  // closing by button, Escape, backdrop or drag first takes the history entry away, then reports
  return () => {
    const value = ref.current.returnValue;
    open.delete(id);
    if (stack().at(-1) !== id) return onClose(value);
    stepBack(() => onClose(value));
  };
}

// Every popup in the shop: a native <dialog>, so the browser handles focus, Escape and the backdrop.
// Mount it to open it. onClose receives the value of the form button that closed it ("" otherwise).
export default function Dialog({ title, label = title, className = "sheet", onClose, children }) {
  const ref = useRef(null);
  const from = useRef(null);

  useLayoutEffect(() => {
    const d = ref.current;
    d.showModal();
    d.querySelector("[data-autofocus]")?.focus();
    return () => d.close();
  }, []);
  const closed = useBackToClose(ref, onClose);

  const close = () => ref.current.close();
  // sheets follow the finger down from their title bar (never from the scrolling content); the drawer closes leftwards
  const start = (e) => { from.current = e.touches.length === 1 ? e.touches[0] : null; };
  const drag = (e) => {
    if (!from.current) return;
    const down = e.touches[0].clientY - from.current.clientY;
    ref.current.style.translate = `0 ${Math.max(0, down)}px`;
  };
  const drop = (e) => {
    if (!from.current) return;
    const down = e.changedTouches[0].clientY - from.current.clientY;
    from.current = null;
    ref.current.style.translate = "";
    if (down > 90) close();
  };
  const swipeAway = className === "drawer" && {
    onTouchStart: start,
    onTouchEnd: (e) => {
      if (!from.current) return;
      const x = e.changedTouches[0].clientX - from.current.clientX;
      const y = e.changedTouches[0].clientY - from.current.clientY;
      if (x < -70 && -x > Math.abs(y) * 1.5) close();
    },
  };

  return (
    <dialog ref={ref} className={className} aria-label={label} {...swipeAway}
      // the open check ignores the late "close" event from React's development double-mount
      onClose={(e) => e.target === ref.current && !ref.current.open && closed()}
      onClick={(e) => e.target === ref.current && close()}>
      <div className="dialog-body">
        {/* the title bar stays put while a long sheet scrolls */}
        {title && (
          <div onTouchStart={start} onTouchMove={drag} onTouchEnd={drop} onTouchCancel={drop}
            className="sticky top-0 z-10 -mx-5 -mt-5 mb-1 flex touch-none items-start justify-between gap-3 bg-surface px-5 pb-2 pt-5">
            <span aria-hidden="true" className="absolute left-1/2 top-2 h-1.5 w-12 -translate-x-1/2 rounded-full bg-ink/15 md:hidden" />
            <h2 className="min-w-0 break-words font-display text-2xl font-bold leading-tight">{title}</h2>
            <button type="button" onClick={close} aria-label="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-4xl hover:bg-mist"><IoIosClose /></button>
          </div>
        )}
        {children}
      </div>
      {/* the page's toasts sit behind an open dialog, so show them inside it too */}
      <Toaster position="top-center" toastOptions={{ className: "app-toast" }} containerStyle={{ top: "calc(80px + env(safe-area-inset-top))", zIndex: 400 }} />
    </dialog>
  );
}

function Question({ text, ok, cancel, danger, input, actions, onAnswer }) {
  const choices = actions || [{ value: "ok", label: ok, className: danger ? "btn-danger" : "btn-wine" }];
  return (
    <form method="dialog" onSubmit={(e) => input && onAnswer(new FormData(e.target).get("answer").trim())}>
      {text && <p className="whitespace-pre-line break-words text-ink/70">{text}</p>}
      {input && (
        <label className="mt-3 block"><span className="label">{input}</span>
          <input name="answer" className="field" autoComplete="off" required data-autofocus />
        </label>
      )}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
        {/* not a submit button, so Enter in the input answers instead of cancelling */}
        {cancel && <button type="button" className="btn-line" onClick={(e) => e.target.closest("dialog").close()}>{cancel}</button>}
        {choices.map((c) => <button key={c.value} value={c.value} className={c.className}>{c.label}</button>)}
      </div>
    </form>
  );
}

// ask({ title, text }) resolves to "ok" (or the chosen action's value, or the typed answer), and "" when dismissed.
export function ask({ title, text, ok = "Yes", cancel = "Cancel", danger, input, actions }) {
  return new Promise((resolve) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    let typed = "";
    const done = (value) => {
      resolve(input ? (value ? typed : "") : value);
      setTimeout(() => { root.unmount(); host.remove(); });
    };
    root.render(
      <Dialog title={title} onClose={done}>
        <Question {...{ text, ok, cancel, danger, input, actions }} onAnswer={(v) => (typed = v)} />
      </Dialog>
    );
  });
}
