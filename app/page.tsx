"use client";

import { useEffect, useMemo, useState } from "react";
import type { Business } from "@/lib/types";
import { loadKeys, saveKeys, type ApiKeys } from "@/lib/storage";
import { businessesToCsv, downloadCsv } from "@/lib/csv";
import SettingsModal from "@/app/components/SettingsModal";
import ResultsTable from "@/app/components/ResultsTable";

type Filter = "all" | "leads" | "none" | "weak" | "good";

const ANALYZE_CHUNK = 5;

export default function Home() {
  const [keys, setKeys] = useState<ApiKeys>({ googleKey: "", anthropicKey: "" });
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [location, setLocation] = useState("");
  const [radiusMiles, setRadiusMiles] = useState(5);
  const [keyword, setKeyword] = useState("");

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState(0);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    setKeys(loadKeys());
  }, []);

  const filteredBusinesses = useMemo(() => {
    const sorted = [...businesses].sort((a, b) => {
      const rank = (s?: string) => (s === "none" ? 0 : s === "weak" ? 1 : s === "good" ? 3 : 2);
      return rank(a.websiteStatus) - rank(b.websiteStatus);
    });
    if (filter === "all") return sorted;
    if (filter === "leads")
      return sorted.filter((b) => b.websiteStatus === "none" || b.websiteStatus === "weak");
    return sorted.filter((b) => (b.websiteStatus || "unknown") === filter);
  }, [businesses, filter]);

  const counts = useMemo(() => {
    const c = { none: 0, weak: 0, good: 0, unknown: 0 };
    businesses.forEach((b) => {
      const s = (b.websiteStatus || "unknown") as keyof typeof c;
      c[s]++;
    });
    return c;
  }, [businesses]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearchError(null);

    if (!keys.googleKey) {
      setSettingsOpen(true);
      setSearchError("Add your Google Maps API key in Settings first.");
      return;
    }
    if (!location.trim()) {
      setSearchError("Enter a location to search.");
      return;
    }

    setSearching(true);
    setBusinesses([]);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          location,
          radiusMiles,
          keyword,
          googleKey: keys.googleKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setBusinesses(data.businesses);
    } catch (err: unknown) {
      setSearchError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  async function handleAnalyzeAll() {
    setAnalyzeError(null);
    if (!keys.anthropicKey) {
      setSettingsOpen(true);
      setAnalyzeError("Add your Anthropic API key in Settings first.");
      return;
    }

    const toAnalyze = businesses.filter((b) => !b.analyzed);
    if (!toAnalyze.length) return;

    setAnalyzing(true);
    setAnalyzeProgress(0);

    for (let i = 0; i < toAnalyze.length; i += ANALYZE_CHUNK) {
      const chunk = toAnalyze.slice(i, i + ANALYZE_CHUNK);
      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ businesses: chunk, anthropicKey: keys.anthropicKey }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Analyze failed");

        const byId = new Map(
          (data.results as { placeId: string; websiteStatus: string; summary: string; pitch: string }[]).map(
            (r) => [r.placeId, r]
          )
        );

        setBusinesses((prev) =>
          prev.map((b) => {
            const r = byId.get(b.placeId);
            if (!r) return b;
            return {
              ...b,
              websiteStatus: r.websiteStatus as Business["websiteStatus"],
              summary: r.summary,
              pitch: r.pitch,
              analyzed: true,
            };
          })
        );
      } catch (err: unknown) {
        setAnalyzeError(err instanceof Error ? err.message : "Analyze failed");
        // mark this chunk as errored so it's not retried in a loop
        setBusinesses((prev) =>
          prev.map((b) =>
            chunk.some((c) => c.placeId === b.placeId)
              ? { ...b, analyzed: true, analyzeError: "Analysis failed" }
              : b
          )
        );
      }
      setAnalyzeProgress(Math.min(i + ANALYZE_CHUNK, toAnalyze.length));
    }

    setAnalyzing(false);
  }

  function handleSaveKeys(newKeys: ApiKeys) {
    setKeys(newKeys);
    saveKeys(newKeys);
    setSettingsOpen(false);
  }

  function handleExport() {
    const csv = businessesToCsv(filteredBusinesses);
    downloadCsv(`leadfinder-${location || "results"}.csv`, csv);
  }

  const unanalyzedCount = businesses.filter((b) => !b.analyzed).length;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">LeadFinder</h1>
          <p className="text-sm text-slate-500">
            Scan Google Maps for businesses with no website (or a weak one) — get AI pitches ready to send.
          </p>
        </div>
        <button
          onClick={() => setSettingsOpen(true)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          ⚙ Settings
        </button>
      </header>

      <form
        onSubmit={handleSearch}
        className="mb-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <div>
          <label className="block text-xs font-medium text-slate-500">Location</label>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Austin, TX or a zip code"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500">Radius</label>
          <select
            value={radiusMiles}
            onChange={(e) => setRadiusMiles(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
          >
            {[1, 2, 5, 10, 15, 25, 30].map((m) => (
              <option key={m} value={m}>
                {m} mi
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500">Business type</label>
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="e.g. plumbers, dentists"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={searching}
            className="w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            {searching ? "Searching…" : "Search"}
          </button>
        </div>
      </form>

      {searchError && (
        <div className="mb-4 rounded-md bg-red-50 px-4 py-2 text-sm text-red-700">{searchError}</div>
      )}
      {analyzeError && (
        <div className="mb-4 rounded-md bg-red-50 px-4 py-2 text-sm text-red-700">{analyzeError}</div>
      )}

      {businesses.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 text-sm">
              {([
                ["all", `All (${businesses.length})`],
                ["leads", `Best leads (${counts.none + counts.weak})`],
                ["none", `No website (${counts.none})`],
                ["weak", `Weak site (${counts.weak})`],
                ["good", `Good site (${counts.good})`],
              ] as [Filter, string][]).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`rounded-full px-3 py-1 font-medium ${
                    filter === key
                      ? "bg-slate-900 text-white"
                      : "bg-white text-slate-600 border border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              {unanalyzedCount > 0 && (
                <button
                  onClick={handleAnalyzeAll}
                  disabled={analyzing}
                  className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {analyzing
                    ? `Analyzing… ${analyzeProgress}/${businesses.length}`
                    : `✨ Analyze ${unanalyzedCount} with AI`}
                </button>
              )}
              <button
                onClick={handleExport}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Export CSV
              </button>
            </div>
          </div>

          <ResultsTable businesses={filteredBusinesses} />
        </>
      )}

      {!businesses.length && !searching && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-400">
          Search a location above to find local businesses and see which ones need a website.
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        initialKeys={keys}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveKeys}
      />
    </main>
  );
}
