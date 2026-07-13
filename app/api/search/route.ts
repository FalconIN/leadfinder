import { NextRequest, NextResponse } from "next/server";
import type { Business, SearchRequestBody } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

// Fixed to the Auckland, NZ region — no location input in the UI, this app
// only ever searches here. Center is roughly Auckland CBD; radius is wide
// enough to cover the greater urban area (North Shore to Manukau/Papakura,
// west to Henderson, east to Botany).
const AUCKLAND_CENTER = { lat: -36.8485, lon: 174.7633 };
const SEARCH_RADIUS_METERS = 35000;

const MAX_RESULTS = 60;
const FETCH_CAP = 250; // raw elements fetched from Overpass before slicing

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

// Strip characters that could break out of the Overpass QL regex literal,
// then escape remaining regex metacharacters so the keyword is matched as a
// plain substring (Overpass's "~" is an unanchored regex search already).
function toOverpassRegex(raw: string) {
  const stripped = raw.replace(/["\\]/g, "");
  return stripped.replace(/[.*+?^${}()|[\]]/g, "\\$&");
}

function buildOverpassQuery(keyword: string) {
  const { lat, lon } = AUCKLAND_CENTER;
  const r = SEARCH_RADIUS_METERS;
  const amenityList = `^(${BUSINESS_AMENITIES.join("|")})$`;
  const kw = keyword.trim();

  if (!kw) {
    // No genre filter — broad category sweep across the whole region.
    return `
[out:json][timeout:25];
(
  nwr(around:${r},${lat},${lon})["shop"]["name"];
  nwr(around:${r},${lat},${lon})["amenity"~"${amenityList}"]["name"];
  nwr(around:${r},${lat},${lon})["office"]["name"];
  nwr(around:${r},${lat},${lon})["craft"]["name"];
  nwr(around:${r},${lat},${lon})["healthcare"]["name"];
);
out center ${FETCH_CAP};
`.trim();
  }

  const kwRe = toOverpassRegex(kw);
  // Match either: the category tag value itself contains the keyword
  // (e.g. shop=hairdresser for "hair"), OR the business name does
  // (e.g. "Joe's Plumbing" for "plumb"). Filtering server-side like this
  // means a genre search isn't at the mercy of the fetch cap truncating
  // results before they're even checked against the keyword.
  return `
[out:json][timeout:25];
(
  nwr(around:${r},${lat},${lon})["shop"~"${kwRe}",i]["name"];
  nwr(around:${r},${lat},${lon})["shop"]["name"~"${kwRe}",i];
  nwr(around:${r},${lat},${lon})["amenity"~"${amenityList}"]["amenity"~"${kwRe}",i];
  nwr(around:${r},${lat},${lon})["amenity"~"${amenityList}"]["name"~"${kwRe}",i];
  nwr(around:${r},${lat},${lon})["office"~"${kwRe}",i]["name"];
  nwr(around:${r},${lat},${lon})["office"]["name"~"${kwRe}",i];
  nwr(around:${r},${lat},${lon})["craft"~"${kwRe}",i]["name"];
  nwr(around:${r},${lat},${lon})["craft"]["name"~"${kwRe}",i];
  nwr(around:${r},${lat},${lon})["healthcare"~"${kwRe}",i]["name"];
  nwr(around:${r},${lat},${lon})["healthcare"]["name"~"${kwRe}",i];
  nwr(around:${r},${lat},${lon})["cuisine"~"${kwRe}",i]["name"];
);
out center ${FETCH_CAP};
`.trim();
}

async function overpassSearch(keyword: string) {
  const query = buildOverpassQuery(keyword);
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
        "OpenStreetMap's free search server is busy right now — wait a minute and try again."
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
    tags["addr:suburb"] || tags["addr:city"],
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

export async function POST(req: NextRequest) {
  try {
    const body: SearchRequestBody = await req.json();
    const keyword = body.keyword || "";

    const elements = await overpassSearch(keyword);

    const seen = new Set<string>();
    const businesses: Business[] = [];

    for (const el of elements) {
      const business = elementToBusiness(el);
      if (!business) continue;

      const dedupeKey = `${business.name.toLowerCase()}|${business.address.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      businesses.push(business);
      if (businesses.length >= MAX_RESULTS) break;
    }

    if (!businesses.length) {
      return NextResponse.json({
        businesses: [],
        center: { lat: AUCKLAND_CENTER.lat, lng: AUCKLAND_CENTER.lon },
        note:
          "No businesses found for that search. Try a broader or different business type.",
      });
    }

    return NextResponse.json({
      businesses,
      center: { lat: AUCKLAND_CENTER.lat, lng: AUCKLAND_CENTER.lon },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
