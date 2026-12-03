import { useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "react-hot-toast";
import { IoIosClose } from "react-icons/io";

// Every popup in the shop: a native <dialog>, so the browser handles focus, Escape and the backdrop.
// Mount it to open it. onClose receives the value of the form button that closed it ("" otherwise).
export default function Dialog({ title, label = title, className = "sheet", onClose, children }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const d = ref.current;
    d.showModal();
    d.querySelector("[data-autofocus]")?.focus();
    return () => d.close();
  }, []);

  return (
    <dialog ref={ref} className={className} aria-label={label}
      // the open check ignores the late "close" event from React's development double-mount
      onClose={(e) => e.target === ref.current && !ref.current.open && onClose(ref.current.returnValue)}
      onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="dialog-body">
        {/* the title bar stays put while a long sheet scrolls */}
        {title && (
          <div className="sticky top-0 z-10 -mx-5 -mt-5 mb-1 flex items-start justify-between gap-3 bg-white px-5 pb-2 pt-5">
            <h2 className="min-w-0 break-words font-display text-2xl font-bold leading-tight">{title}</h2>
            <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-4xl hover:bg-mist"><IoIosClose /></button>
          </div>
        )}
        {children}
      </div>
      {/* the page's toasts sit behind an open dialog, so show them inside it too */}
      <Toaster position="top-center" containerStyle={{ top: "calc(80px + env(safe-area-inset-top))", zIndex: 400 }} />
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
