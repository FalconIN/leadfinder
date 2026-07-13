"use client";

import { useState, useEffect } from "react";
import type { ApiKeys } from "@/lib/storage";

export default function SettingsModal({
  open,
  initialKeys,
  onClose,
  onSave,
}: {
  open: boolean;
  initialKeys: ApiKeys;
  onClose: () => void;
  onSave: (keys: ApiKeys) => void;
}) {
  const [googleKey, setGoogleKey] = useState(initialKeys.googleKey);
  const [anthropicKey, setAnthropicKey] = useState(initialKeys.anthropicKey);

  useEffect(() => {
    setGoogleKey(initialKeys.googleKey);
    setAnthropicKey(initialKeys.anthropicKey);
  }, [initialKeys, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-semibold text-slate-900">Settings</h2>
        <p className="mt-1 text-sm text-slate-500">
          Your keys are stored only in this browser (localStorage) and sent
          directly to the search/analyze requests. They are never saved on a
          server.
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Google Maps API key
            </label>
            <input
              type="password"
              value={googleKey}
              onChange={(e) => setGoogleKey(e.target.value)}
              placeholder="AIza..."
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-400">
              Needs Geocoding API + Places API enabled. See setup guide below.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Anthropic API key
            </label>
            <input
              type="password"
              value={anthropicKey}
              onChange={(e) => setAnthropicKey(e.target.value)}
              placeholder="sk-ant-..."
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-400">
              Used to write business summaries and sales pitches.
            </p>
          </div>
        </div>

        <details className="mt-5 rounded-md bg-slate-50 p-3 text-xs text-slate-600">
          <summary className="cursor-pointer font-medium text-slate-700">
            How do I get these keys?
          </summary>
          <div className="mt-2 space-y-2">
            <p>
              <strong>Google Maps API key:</strong> Go to{" "}
              <a
                className="text-blue-600 underline"
                href="https://console.cloud.google.com/"
                target="_blank"
                rel="noreferrer"
              >
                console.cloud.google.com
              </a>{" "}
              → create a project → APIs &amp; Services → Library → enable
              &quot;Places API&quot; and &quot;Geocoding API&quot; → APIs &amp;
              Services → Credentials → Create Credentials → API key. Google
              requires a billing account, but gives $200/month free usage,
              which covers thousands of searches.
            </p>
            <p>
              <strong>Anthropic API key:</strong> Go to{" "}
              <a
                className="text-blue-600 underline"
                href="https://console.anthropic.com/settings/keys"
                target="_blank"
                rel="noreferrer"
              >
                console.anthropic.com/settings/keys
              </a>{" "}
              → Create Key. Add a few dollars of credit; analyzing a batch of
              leads costs fractions of a cent per business.
            </p>
          </div>
        </details>

        <div className="mt-6 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave({ googleKey, anthropicKey })}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
