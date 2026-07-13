import type { Business } from "@/lib/types";

export function businessesToCsv(businesses: Business[]): string {
  const headers = [
    "Name",
    "Category",
    "Address",
    "Phone",
    "Rating",
    "Rating Count",
    "Website",
    "Website Status",
    "Summary",
    "Pitch",
  ];

  const escape = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const rows = businesses.map((b) =>
    [
      b.name,
      b.category,
      b.address,
      b.phone,
      b.rating,
      b.ratingCount,
      b.website || "",
      b.websiteStatus || "unknown",
      b.summary || "",
      b.pitch || "",
    ]
      .map(escape)
      .join(",")
  );

  return [headers.join(","), ...rows].join("\n");
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
