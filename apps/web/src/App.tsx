import { useEffect, useState } from "react";
import type { Language } from "./i18n";
import MapPage from "./pages/MapPage";
import PrivacyPage from "./pages/PrivacyPage";

const LANGUAGE_KEY = "t3adi-language";
// After "#", so it opens on any host without a server rule, and offline.
const PRIVACY_HASH = "#privacy";

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (saved === "ar" || saved === "fr" || saved === "en") return saved;
  } catch {
    // ignore storage errors
  }
  return "fr";
}

export default function App() {
  const [language, setLanguage] = useState<Language>(getInitialLanguage);
  const [privacyOpen, setPrivacyOpen] = useState(
    () => window.location.hash === PRIVACY_HASH,
  );
  // Someone who opens the privacy page directly must not be asked for their
  // position, nor contact the map service, before reading it.
  const [mapStarted, setMapStarted] = useState(!privacyOpen);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem(LANGUAGE_KEY, language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  useEffect(() => {
    const handleHashChange = () => {
      const open = window.location.hash === PRIVACY_HASH;
      setPrivacyOpen(open);
      if (!open) setMapStarted(true);
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  function closePrivacy() {
    // Going back keeps the phone's back button from reopening the page.
    if (mapStarted) window.history.back();
    else window.location.replace("#");
  }

  return (
    <>
      {mapStarted && (
        // Kept while the privacy page covers it, so a trip isn't lost.
        <div className={privacyOpen ? "invisible" : undefined}>
          <MapPage language={language} onLanguageChange={setLanguage} />
        </div>
      )}
      {privacyOpen && (
        <PrivacyPage
          language={language}
          onLanguageChange={setLanguage}
          onClose={closePrivacy}
        />
      )}
    </>
  );
}
