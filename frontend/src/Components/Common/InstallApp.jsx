import { useEffect, useState } from "react";
import { MdInstallMobile } from "react-icons/md";

// The browser fires this once, early; keep it until a button asks for it.
let savedPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  savedPrompt = e;
  window.dispatchEvent(new Event("app-installable"));
});

export default function InstallApp({ className = "" }) {
  const [prompt, setPrompt] = useState(savedPrompt);

  useEffect(() => {
    const update = () => setPrompt(savedPrompt);
    window.addEventListener("app-installable", update);
    return () => window.removeEventListener("app-installable", update);
  }, []);

  if (!prompt) return null;
  const install = async () => {
    prompt.prompt();
    await prompt.userChoice;
    savedPrompt = null;
    window.dispatchEvent(new Event("app-installable"));
  };

  return (
    <button type="button" onClick={install} className={`btn-wine w-full ${className}`}>
      <MdInstallMobile /> Install the app
    </button>
  );
}
