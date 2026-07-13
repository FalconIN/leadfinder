"use client";

import { useEffect, useState } from "react";
import type { BusinessCandidate } from "@/lib/types";
import { loadKeys, saveKeys, type ApiKeys } from "@/lib/storage";
import SettingsModal from "@/app/components/SettingsModal";

type Stage = "search" | "details";

interface EditableBusiness {
  name: string;
  category: string;
  address: string;
  phone: string;
  website: string;
}

const EMPTY_BUSINESS: EditableBusiness = {
  name: "",
  category: "",
  address: "",
  phone: "",
  website: "",
};

export default function Home() {
  const [keys, setKeys] = useState<ApiKeys>({ anthropicKey: "" });
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [stage, setStage] = useState<Stage>("search");

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<BusinessCandidate[] | null>(null);

  const [business, setBusiness] = useState<EditableBusiness>(EMPTY_BUSINESS);
  const [reviewsText, setReviewsText] = useState("");

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [brief, setBrief] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setKeys(loadKeys());
  }, []);

  async function handleFind(e: React.FormEvent) {
    e.preventDefault();
    setSearchError(null);
    setCandidates(null);
    if (!query.trim()) {
      setSearchError("Enter a business name.");
      return;
    }
    setSearching(true);
    try {
      const res = await fetch("/api/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: query }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lookup failed");
      setCandidates(data.candidates);
      if (!data.candidates.length) {
        setSearchError(
          "No exact match found in OpenStreetMap. You can enter the details manually below."
        );
      }
    } catch (err: unknown) {
      setSearchError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setSearching(false);
    }
  }

  function pickCandidate(c: BusinessCandidate) {
    setBusiness({
      name: c.name,
      category: c.category,
      address: c.address,
      phone: c.phone || "",
      website: c.website || "",
    });
    setBrief(null);
    setStage("details");
  }

  function enterManually() {
    setBusiness({ ...EMPTY_BUSINESS, name: query });
    setBrief(null);
    setStage("details");
  }

  async function handleGenerate() {
    setGenError(null);
    if (!keys.anthropicKey) {
      setSettingsOpen(true);
      setGenError("Add your Anthropic API key in Settings first.");
      return;
    }
    if (!business.name.trim()) {
      setGenError("Business name is required.");
      return;
    }

    setGenerating(true);
    setBrief(null);
    try {
      const res = await fetch("/api/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          business: {
            name: business.name,
            category: business.category || "business",
            address: business.address,
            phone: business.phone || null,
            website: business.website || null,
          },
          reviewsText,
          anthropicKey: keys.anthropicKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Brief generation failed");
      setBrief(data.brief);
    } catch (err: unknown) {
      setGenError(err instanceof Error ? err.message : "Brief generation failed");
    } finally {
      setGenerating(false);
    }
  }

  function handleSaveKeys(newKeys: ApiKeys) {
    setKeys(newKeys);
    saveKeys(newKeys);
    setSettingsOpen(false);
  }

  async function handleCopy() {
    if (!brief) return;
    await navigator.clipboard.writeText(brief);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">LeadFinder — Auckland</h1>
          <p className="text-sm text-slate-500">
            Type a business name, paste in a few reviews, and get a ready-to-use website brief for Cursor / Claude Code.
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
        onSubmit={handleFind}
        className="mb-4 flex gap-2 rounded-xl border border-slate-200 bg-white p-4"
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. Best Cafe Ponsonby"
          className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={searching}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
        >
          {searching ? "Searching…" : "Find business"}
        </button>
      </form>

      {searchError && (
        <div className="mb-4 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-700">
          {searchError}
        </div>
      )}

      {candidates && candidates.length > 0 && stage === "search" && (
        <div className="mb-6 space-y-2">
          {candidates.map((c) => (
            <button
              key={c.osmId}
              onClick={() => pickCandidate(c)}
              className="block w-full rounded-lg border border-slate-200 bg-white p-3 text-left hover:border-slate-400 hover:bg-slate-50"
            >
              <div className="font-medium text-slate-900">{c.name}</div>
              <div className="text-xs text-slate-500">{c.category} · {c.address}</div>
              <div className="text-xs text-slate-400">
                {c.website ? c.website : "No website found"}
              </div>
            </button>
          ))}
        </div>
      )}

      {stage === "search" && (
        <button
          onClick={enterManually}
          className="mb-6 text-sm text-slate-500 underline hover:text-slate-700"
        >
          Can&apos;t find it? Enter details manually instead
        </button>
      )}

      {stage === "details" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Business details</h2>
              <button
                onClick={() => {
                  setStage("search");
                  setBrief(null);
                }}
                className="text-xs text-slate-400 underline hover:text-slate-600"
              >
                ← back to search
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-500">Name</label>
                <input
                  value={business.name}
                  onChange={(e) => setBusiness({ ...business, name: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500">Category</label>
                <input
                  value={business.category}
                  onChange={(e) => setBusiness({ ...business, category: e.target.value })}
                  placeholder="e.g. cafe, plumber, dentist"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-500">Address</label>
                <input
                  value={business.address}
                  onChange={(e) => setBusiness({ ...business, address: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500">Phone</label>
                <input
                  value={business.phone}
                  onChange={(e) => setBusiness({ ...business, phone: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500">
                  Website (leave blank if none)
                </label>
                <input
                  value={business.website}
                  onChange={(e) => setBusiness({ ...business, website: e.target.value })}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <label className="block text-sm font-semibold text-slate-900">
              Paste customer reviews
            </label>
            <p className="mt-1 text-xs text-slate-500">
              Copy a handful of reviews from Google Maps, Yelp, or Facebook and paste them here — any format is fine, the AI will parse them out.
            </p>
            <textarea
              value={reviewsText}
              onChange={(e) => setReviewsText(e.target.value)}
              rows={8}
              placeholder={`"Amazing coffee and super friendly staff!" - Jane D.\n\n"Best haircut I've had in Auckland." - Mike T.\n\n...`}
              className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>

          {genError && (
            <div className="rounded-md bg-red-50 px-4 py-2 text-sm text-red-700">{genError}</div>
          )}

          <button
            onClick={handleGenerate}
            disabled={generating}
            className="w-full rounded-md bg-indigo-600 px-4 py-3 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {generating ? "Generating brief…" : "✨ Generate website brief"}
          </button>

          {brief && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Website brief</h2>
                <button
                  onClick={handleCopy}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copied ? "Copied!" : "Copy brief"}
                </button>
              </div>
              <pre className="max-h-[600px] overflow-auto whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-xs leading-relaxed text-slate-800">
                {brief}
              </pre>
            </div>
          )}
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
