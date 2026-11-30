import { useEffect, useState } from "react";

// "Add to home screen" for regular customers.
// Android / Chrome: the browser hands us an install prompt; the button opens it.
// iPhone / iPad: Safari has no prompt, so we show the two taps to do it by hand.
// Already installed (opened from the home screen): nothing is shown.
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;

export default function InstallApp() {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [showIosTip, setShowIosTip] = useState(false);

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setPrompt(e); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  if (prompt) {
    return (
      <button
        type="button"
        className="btn btn-outline btn-sm install-btn"
        onClick={async () => {
          prompt.prompt();
          await prompt.userChoice.catch(() => {});
          setPrompt(null);
        }}
      >
        📲 Add to home screen
      </button>
    );
  }

  if (isIos()) {
    return (
      <div className="install-ios">
        <button type="button" className="btn btn-outline btn-sm install-btn" onClick={() => setShowIosTip((v) => !v)} aria-expanded={showIosTip}>
          📲 Add to home screen
        </button>
        {showIosTip && (
          <p className="install-tip">
            In Safari, tap <strong>Share</strong> <span aria-hidden="true">⎋</span>, then <strong>Add to Home Screen</strong>.
            <span lang="ta"> Safari-யில் பகிர் பொத்தானை அழுத்தி, “Add to Home Screen” தேர்வு செய்யவும்.</span>
          </p>
        )}
      </div>
    );
  }

  return null;
}
