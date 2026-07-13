"use client";

import type { Business } from "@/lib/types";

const STATUS_STYLES: Record<string, string> = {
  none: "bg-red-100 text-red-700",
  weak: "bg-amber-100 text-amber-700",
  good: "bg-emerald-100 text-emerald-700",
  unknown: "bg-slate-100 text-slate-500",
};

const STATUS_LABEL: Record<string, string> = {
  none: "No website",
  weak: "Weak site",
  good: "Good site",
  unknown: "Not analyzed",
};

export default function ResultsTable({ businesses }: { businesses: Business[] }) {
  if (!businesses.length) return null;

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            <th className="px-4 py-3 text-left font-medium text-slate-500">Business</th>
            <th className="px-4 py-3 text-left font-medium text-slate-500">Status</th>
            <th className="px-4 py-3 text-left font-medium text-slate-500">What they do</th>
            <th className="px-4 py-3 text-left font-medium text-slate-500">Pitch angle</th>
            <th className="px-4 py-3 text-left font-medium text-slate-500">Contact</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {businesses.map((b) => {
            const status = b.websiteStatus || "unknown";
            return (
              <tr key={b.placeId} className="align-top hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{b.name}</div>
                  <div className="text-xs text-slate-500">{b.category}</div>
                  <div className="text-xs text-slate-400">{b.address}</div>
                  {b.rating != null && (
                    <div className="mt-1 text-xs text-slate-400">
                      ★ {b.rating} ({b.ratingCount ?? 0})
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-full px-2 py-1 text-xs font-medium ${STATUS_STYLES[status]}`}
                  >
                    {STATUS_LABEL[status]}
                  </span>
                  {b.website && (
                    <div className="mt-1">
                      <a
                        href={b.website}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-blue-600 underline break-all"
                      >
                        {b.website}
                      </a>
                    </div>
                  )}
                  {b.analyzeError && (
                    <div className="mt-1 text-xs text-red-500">{b.analyzeError}</div>
                  )}
                </td>
                <td className="px-4 py-3 max-w-xs text-slate-700">
                  {b.summary || <span className="text-slate-300">—</span>}
                </td>
                <td className="px-4 py-3 max-w-xs text-slate-700">
                  {b.pitch || <span className="text-slate-300">—</span>}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                  {b.phone || <span className="text-slate-300">—</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
