import { useEffect, useState } from "react";
import type { Language } from "./i18n";
import HowPage from "./pages/HowPage";
import MapPage from "./pages/MapPage";
import PrivacyPage from "./pages/PrivacyPage";

const LANGUAGE_KEY = "t3adi-language";
// After "#", so they open on any host without a server rule, and offline.
const INFO_PAGES = new Map([
  ["#how", HowPage],
  ["#privacy", PrivacyPage],
]);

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
  const [hash, setHash] = useState(() => window.location.hash);
  const InfoPage = INFO_PAGES.get(hash);
  // Someone who opens one of these pages directly must not be asked for their
  // position, nor contact the map service, before reading it.
  const [mapStarted, setMapStarted] = useState(!InfoPage);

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
      setHash(window.location.hash);
      if (!INFO_PAGES.has(window.location.hash)) setMapStarted(true);
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  function closeInfoPage() {
    // Going back keeps the phone's back button from reopening the page.
    if (mapStarted) window.history.back();
    else window.location.replace("#");
  }

  return (
    <>
      {mapStarted && (
        // Kept while a page covers it, so a trip isn't lost.
        <div className={InfoPage ? "invisible" : undefined}>
          <MapPage language={language} onLanguageChange={setLanguage} />
        </div>
      )}
      {InfoPage && (
        <InfoPage
          key={hash}
          language={language}
          onLanguageChange={setLanguage}
          onClose={closeInfoPage}
        />
      )}
    </>
  );
}
