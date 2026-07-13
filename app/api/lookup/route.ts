import { NextRequest, NextResponse } from "next/server";
import type { BusinessCandidate, LookupRequestBody } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

const USER_AGENT = "LeadFinderApp/1.0 (https://github.com/FalconIN/leadfinder)";
// left(min_lon), top(max_lat), right(max_lon), bottom(min_lat) — greater Auckland region
const AUCKLAND_VIEWBOX = "174.4,-36.3,175.3,-37.3";

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  class?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string> | null;
}

function titleCase(s: string) {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeWebsite(raw?: string | null) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function buildAddress(address: Record<string, string> | undefined, fallback: string) {
  if (!address) return fallback;
  const parts = [
    [address.house_number, address.road].filter(Boolean).join(" "),
    address.suburb || address.city_district || address.city,
    address.postcode,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : fallback;
}

export async function POST(req: NextRequest) {
  try {
    const body: LookupRequestBody = await req.json();
    const name = (body.name || "").trim();

    if (!name) {
      return NextResponse.json({ error: "Enter a business name." }, { status: 400 });
    }

    const url =
      `https://nominatim.openstreetmap.org/search?format=json&limit=6` +
      `&addressdetails=1&extratags=1&countrycodes=nz` +
      `&viewbox=${AUCKLAND_VIEWBOX}&bounded=1` +
      `&q=${encodeURIComponent(`${name}, Auckland, New Zealand`)}`;

    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" },
    });
    if (!res.ok) throw new Error(`Lookup failed (${res.status})`);
    const data: NominatimResult[] = await res.json();

    const candidates: BusinessCandidate[] = data
      .filter((r) => r.class !== "boundary" && r.class !== "place")
      .map((r) => {
        const extratags = r.extratags || {};
        const category = titleCase(r.type || r.class || "business");
        return {
          osmId: String(r.place_id),
          name: r.display_name.split(",")[0],
          address: buildAddress(r.address, r.display_name),
          phone: extratags.phone || extratags["contact:phone"] || null,
          category,
          website: normalizeWebsite(extratags.website || extratags["contact:website"]),
          lat: parseFloat(r.lat),
          lng: parseFloat(r.lon),
        };
      });

    return NextResponse.json({ candidates });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
