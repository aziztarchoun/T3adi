import { useCallback, useEffect, useRef, useState } from "react";
import type { FlaggedReportDto } from "@road-safety-map/shared";
import {
  dismissReportFlags,
  fetchFlaggedReports,
  hideReport,
  unhideReport,
} from "../api/reports";
import { translations, type Language } from "../i18n";
import { formatDateTime } from "../utils/format";

const TOKEN_KEY = "t3adi-moderator-token";

interface ModerationPageProps {
  language: Language;
}

function ReportCard({
  report,
  token,
  language,
  copy,
  onAction,
}: {
  report: FlaggedReportDto;
  token: string;
  language: Language;
  copy: (typeof translations)[Language];
  onAction: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const severityColors: Record<string, string> = {
    caution: "bg-amber-100 text-amber-800",
    dangerous: "bg-red-100 text-red-800",
    blocked: "bg-slate-800 text-white",
  };

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      onAction();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      {/* Header row */}
      <div className="mb-3 flex flex-wrap items-start gap-2">
        <span
          className={`rounded-lg px-2.5 py-1 text-xs font-bold ${severityColors[report.reportSeverity] ?? "bg-slate-100 text-slate-700"}`}
        >
          {copy.severityLabel[report.reportSeverity]}
        </span>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {copy.type[report.reportType]}
        </span>
        {report.reasons.map((reason) => (
          <span
            key={reason}
            className="rounded-lg border border-dashed border-slate-300 px-2.5 py-1 text-xs text-slate-600"
          >
            {copy.flagReason[reason]}
          </span>
        ))}
      </div>

      <div className="mb-3 text-sm text-slate-600">
        {report.autoHiddenAt ? (
          <p className="font-semibold text-red-700">
            {copy.autoHidden} · {formatDateTime(report.autoHiddenAt, language)}
          </p>
        ) : (
          report.lastFlaggedAt && (
            <p>
              {copy.lastFlagged} ·{" "}
              {formatDateTime(report.lastFlaggedAt, language)}
            </p>
          )
        )}
        <p>
          {copy.flaggedBy}: {report.flaggedBy}
        </p>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        {report.reportStatus === "hidden" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => act(() => unhideReport(report.reportId, token))}
            className="min-h-11 rounded-xl bg-emerald-700 text-white hover:bg-emerald-800 px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {copy.unhideReport}
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => act(() => hideReport(report.reportId, token))}
              className="min-h-11 rounded-xl bg-red-600 text-white hover:bg-red-700 px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {copy.hideReport}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                act(() => dismissReportFlags(report.reportId, token))
              }
              className="min-h-11 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {copy.dismissFlags}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function ModerationPage({ language }: ModerationPageProps) {
  const copy = translations[language];
  const [token, setToken] = useState<string>(() => {
    try {
      return sessionStorage.getItem(TOKEN_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [tokenInput, setTokenInput] = useState("");
  const [authError, setAuthError] = useState(false);
  const [reports, setReports] = useState<FlaggedReportDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const load = useCallback(async (tok: string) => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchFlaggedReports(tok);
      setReports(data);
    } catch (err) {
      if (err instanceof Error && err.message === "unauthorized") {
        setAuthError(true);
        setToken("");
        try {
          sessionStorage.removeItem(TOKEN_KEY);
        } catch {
          // ignore
        }
      } else {
        setError(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      void load(token);
    }
  }, [token, load]);

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const t = tokenInput.trim();
    if (!t) return;
    setAuthError(false);
    try {
      sessionStorage.setItem(TOKEN_KEY, t);
    } catch {
      // ignore
    }
    setToken(t);
  }

  const isRtl = language === "ar";

  // ── Not logged in ──────────────────────────────────────────────────────────
  if (!token) {
    return (
      <div
        dir={isRtl ? "rtl" : "ltr"}
        className="flex min-h-screen items-center justify-center bg-slate-50 p-4"
      >
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
          <h1 className="mb-4 text-xl font-bold text-slate-900">
            {copy.moderation}
          </h1>
          <form onSubmit={handleLogin} className="flex flex-col gap-3">
            <label
              htmlFor="mod-token"
              className="text-sm font-semibold text-slate-700"
            >
              {copy.moderatorTokenLabel}
            </label>
            <input
              id="mod-token"
              type="password"
              autoComplete="current-password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder={copy.moderatorTokenPrompt}
              className="min-h-11 rounded-xl border border-slate-200 px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            />
            {authError && (
              <p className="text-sm text-red-600">{copy.moderatorTokenError}</p>
            )}
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-slate-900 font-semibold text-white transition hover:bg-slate-700"
            >
              {copy.moderatorTokenSubmit}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ── Logged in ──────────────────────────────────────────────────────────────
  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-slate-50 pb-16">
      {/* Top bar */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm">
        <h1 className="text-lg font-bold text-slate-900">{copy.moderation}</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load(token)}
            disabled={loading}
            className="min-h-11 min-w-11 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
          >
            ↻
          </button>
          <button
            type="button"
            onClick={() => {
              try {
                sessionStorage.removeItem(TOKEN_KEY);
              } catch {
                // ignore
              }
              setToken("");
              setTokenInput("");
              setReports([]);
            }}
            className="min-h-11 min-w-11 rounded-xl bg-slate-100 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
          >
            ✕
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-6">
        {loading && (
          <p className="text-center text-slate-500">{copy.moderationLoading}</p>
        )}
        {error && !loading && (
          <p className="text-center text-red-600">{copy.moderationError}</p>
        )}
        {!loading && !error && reports.length === 0 && (
          <p className="text-center text-slate-500">{copy.noFlags}</p>
        )}
        {!loading && !error && reports.length > 0 && (
          <>
            <p className="mb-4 text-sm text-slate-500">
              {reports.length} {copy.flaggedReports}
            </p>
            <div className="flex flex-col gap-4">
              {reports.map((report) => (
                <ReportCard
                  key={report.reportId}
                  report={report}
                  token={token}
                  language={language}
                  copy={copy}
                  onAction={() => void load(token)}
                />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
