import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { MdInstallMobile } from "react-icons/md";
import { IoIosClose } from "react-icons/io";

// The browser fires this once, early; keep it until a button asks for it.
let savedPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  savedPrompt = e;
  window.dispatchEvent(new Event("app-installable"));
});

const installed = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;

// Where the browser offers no install button of its own, tell people where it hides.
function howTo(ua = navigator.userAgent) {
  if (/iPad|iPhone|iPod/.test(ua)) return "Tap the Share button, then Add to Home Screen.";
  if (/EdgA\//.test(ua)) return "Tap the menu (☰) at the bottom of Edge, then Add to phone.";
  if (/Edg\//.test(ua)) return "Open the Edge menu (…), choose Apps, then Install this site as an app.";
  return "Open your browser menu, then choose Install app or Add to Home screen.";
}

// The browser's own install prompt where there is one, otherwise the steps to follow.
function useInstall() {
  const [prompt, setPrompt] = useState(savedPrompt);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const update = () => setPrompt(savedPrompt);
    window.addEventListener("app-installable", update);
    window.addEventListener("appinstalled", update);
    return () => {
      window.removeEventListener("app-installable", update);
      window.removeEventListener("appinstalled", update);
    };
  }, []);

  const install = async () => {
    if (!prompt) return setHelp((h) => !h);
    prompt.prompt();
    await prompt.userChoice;
    savedPrompt = null;
    window.dispatchEvent(new Event("app-installable"));
  };
  return { install, steps: help && !prompt ? howTo() : "" };
}

export default function InstallApp({ className = "", buttonClass = "btn-wine w-full" }) {
  const { install, steps } = useInstall();
  if (installed()) return null;
  return (
    <div className={className}>
      <button type="button" onClick={install} className={buttonClass}>
        <MdInstallMobile className="shrink-0 text-xl" /> Install the app
      </button>
      {steps && <p role="status" className="mt-2 rounded-xl bg-mist p-3 text-sm text-ink">{steps}</p>}
    </div>
  );
}

// Phones: a button floating at the bottom right until the app is installed or the visitor closes it.
export function FloatingInstall() {
  const { install, steps } = useInstall();
  const [closed, setClosed] = useState(() => sessionStorage.getItem("install-closed") === "1");
  const { pathname } = useLocation(); // the account page has its own install row
  // not on the shop and product pages either: there it would sit on the filter button and the photo strip
  if (closed || installed() || pathname === "/dashboard" || pathname.startsWith("/products")) return null;
  const close = () => {
    sessionStorage.setItem("install-closed", "1");
    setClosed(true);
  };
  return (
    <div className="install-fab fixed right-3 z-[180] flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 lg:hidden">
      {steps && <p role="status" className="card max-w-64 p-3 text-sm">{steps}</p>}
      <div className="flex items-center rounded-full bg-wine text-white shadow-lg">
        <button type="button" onClick={install} className="flex min-h-12 items-center gap-2 pl-4 pr-1 font-bold">
          <MdInstallMobile className="text-xl" /> Get the app
        </button>
        <button type="button" onClick={close} aria-label="Hide the app button" className="grid h-12 w-11 place-items-center text-2xl"><IoIosClose /></button>
      </div>
    </div>
  );
}
