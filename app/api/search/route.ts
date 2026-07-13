import { NextRequest, NextResponse } from "next/server";
import type { Business, SearchRequestBody } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MILES_TO_METERS = 1609.34;
const MAX_RADIUS_METERS = 50000; // cap like Google's old limit, keeps Overpass queries fast
const MAX_RESULTS = 60;
const OVERPASS_FETCH_CAP = 180; // raw elements fetched before keyword filtering/slicing

const USER_AGENT = "LeadFinderApp/1.0 (https://github.com/FalconIN/leadfinder)";

// Amenity values worth treating as "businesses" (OSM has tons of amenity=* that
// aren't businesses, e.g. bench, waste_basket — this keeps results relevant).
const BUSINESS_AMENITIES = [
  "restaurant", "cafe", "bar", "pub", "fast_food", "bank", "pharmacy",
  "dentist", "doctors", "clinic", "veterinary", "car_repair", "car_wash",
  "hairdresser", "beauty_salon", "laundry", "dry_cleaning", "driving_school",
  "gym", "cinema", "nightclub", "childcare", "kindergarten", "fuel",
  "post_office", "travel_agency", "money_lender", "bureau_de_change",
  "conference_centre", "events_venue",
];

interface OverpassElement {
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements: OverpassElement[];
}

// Bounding box for the greater Auckland Council region (NZ), used to keep
// geocoding results locked to Auckland even if a suburb name is ambiguous
// or matches a place elsewhere in the world.
// left(min_lon), top(max_lat), right(max_lon), bottom(min_lat)
const AUCKLAND_VIEWBOX = "174.4,-36.3,175.3,-37.3";

async function geocode(location: string): Promise<{ lat: number; lon: number }> {
  // Always resolve within Auckland, NZ — appending it keeps short suburb
  // names (e.g. "Ponsonby", "CBD") from resolving to same-named places
  // elsewhere, and bounded=1 + the viewbox hard-restricts results to the
  // Auckland region even if the query text is loose.
  const query = /auckland/i.test(location)
    ? location
    : `${location}, Auckland, New Zealand`;

  const url =
    `https://nominatim.openstreetmap.org/search?format=json&limit=1` +
    `&q=${encodeURIComponent(query)}` +
    `&viewbox=${AUCKLAND_VIEWBOX}&bounded=1&countrycodes=nz`;

  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" },
  });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data) || !data.length) {
    throw new Error(
      `Could not find "${location}" within Auckland. Try a suburb name (e.g. "Ponsonby", "Manukau", "CBD") or a street address.`
    );
  }
  return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) };
}

function buildOverpassQuery(lat: number, lon: number, radiusMeters: number) {
  const r = Math.round(radiusMeters);
  const amenityRegex = BUSINESS_AMENITIES.join("|");
  return `
[out:json][timeout:25];
(
  nwr(around:${r},${lat},${lon})["shop"]["name"];
  nwr(around:${r},${lat},${lon})["amenity"~"^(${amenityRegex})$"]["name"];
  nwr(around:${r},${lat},${lon})["office"]["name"];
  nwr(around:${r},${lat},${lon})["craft"]["name"];
  nwr(around:${r},${lat},${lon})["healthcare"]["name"];
);
out center ${OVERPASS_FETCH_CAP};
`.trim();
}

async function overpassSearch(lat: number, lon: number, radiusMeters: number) {
  const query = buildOverpassQuery(lat, lon, radiusMeters);
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: `data=${encodeURIComponent(query)}`,
  });

  if (!res.ok) {
    if (res.status === 429 || res.status === 504) {
      throw new Error(
        "OpenStreetMap's free search server is busy right now — wait a minute and try again (or try a smaller radius)."
      );
    }
    throw new Error(`OpenStreetMap search failed (${res.status})`);
  }

  const data: OverpassResponse = await res.json();
  return data.elements || [];
}

function titleCase(s: string) {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeWebsite(raw?: string) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function buildAddress(tags: Record<string, string>, lat: number, lon: number) {
  const parts = [
    [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" "),
    tags["addr:city"],
    tags["addr:state"],
    tags["addr:postcode"],
  ].filter(Boolean);
  if (parts.length) return parts.join(", ");
  return `Near ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
}

function elementToBusiness(el: OverpassElement): Business | null {
  const tags = el.tags || {};
  const name = tags.name;
  if (!name) return null;

  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat == null || lon == null) return null;

  const category =
    tags.craft || tags.shop || tags.office || tags.healthcare || tags.amenity || "business";

  return {
    placeId: `osm-${el.id}`,
    name,
    address: buildAddress(tags, lat, lon),
    phone: tags.phone || tags["contact:phone"] || null,
    category: titleCase(category),
    rating: null,
    ratingCount: null,
    website: normalizeWebsite(tags.website || tags["contact:website"]),
    lat,
    lng: lon,
  };
}

function matchesKeyword(business: Business, tags: Record<string, string>, keyword: string) {
  if (!keyword.trim()) return true;
  const kw = keyword.trim().toLowerCase();
  const haystack = [
    business.name,
    business.category,
    tags.shop,
    tags.amenity,
    tags.office,
    tags.craft,
    tags.healthcare,
    tags.cuisine,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(kw);
}

export async function POST(req: NextRequest) {
  try {
    const body: SearchRequestBody = await req.json();
    const { location, radiusMiles, keyword } = body;

    if (!location) {
      return NextResponse.json({ error: "Missing location." }, { status: 400 });
    }

    const { lat, lon } = await geocode(location);
    const radiusMeters = Math.min((radiusMiles || 5) * MILES_TO_METERS, MAX_RADIUS_METERS);

    const elements = await overpassSearch(lat, lon, radiusMeters);

    const seen = new Set<string>();
    const businesses: Business[] = [];

    for (const el of elements) {
      const business = elementToBusiness(el);
      if (!business) continue;
      if (!matchesKeyword(business, el.tags || {}, keyword || "")) continue;

      const dedupeKey = `${business.name.toLowerCase()}|${business.address.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      businesses.push(business);
      if (businesses.length >= MAX_RESULTS) break;
    }

    if (!businesses.length) {
      return NextResponse.json({
        businesses: [],
        center: { lat, lng: lon },
        note:
          "No businesses found. OpenStreetMap coverage varies by area — try a larger radius, a broader business type, or a nearby city center.",
      });
    }

    return NextResponse.json({ businesses, center: { lat, lng: lon } });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
