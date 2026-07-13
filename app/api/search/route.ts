import { NextRequest, NextResponse } from "next/server";
import type { Business, SearchRequestBody } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MILES_TO_METERS = 1609.34;
const MAX_RESULTS = 60; // 3 pages of Nearby Search

interface GeocodeResult {
  results: { geometry: { location: { lat: number; lng: number } } }[];
  status: string;
  error_message?: string;
}

interface PlacesNearbyResult {
  results: {
    place_id: string;
    name: string;
    vicinity?: string;
    geometry: { location: { lat: number; lng: number } };
    rating?: number;
    user_ratings_total?: number;
    types?: string[];
    business_status?: string;
  }[];
  next_page_token?: string;
  status: string;
  error_message?: string;
}

interface PlaceDetailsResult {
  result?: {
    formatted_phone_number?: string;
    formatted_address?: string;
    website?: string;
  };
  status: string;
  error_message?: string;
}

async function geocode(location: string, key: string) {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
    location
  )}&key=${key}`;
  const res = await fetch(url);
  const data: GeocodeResult = await res.json();
  if (data.status !== "OK" || !data.results.length) {
    throw new Error(
      `Could not find location "${location}": ${data.status}${
        data.error_message ? " - " + data.error_message : ""
      }`
    );
  }
  return data.results[0].geometry.location;
}

async function nearbySearch(
  lat: number,
  lng: number,
  radiusMeters: number,
  keyword: string,
  key: string
) {
  const all: PlacesNearbyResult["results"] = [];
  let pageToken: string | undefined;
  let guard = 0;

  do {
    const url = new URL(
      "https://maps.googleapis.com/maps/api/place/nearbysearch/json"
    );
    url.searchParams.set("location", `${lat},${lng}`);
    url.searchParams.set("radius", String(Math.min(radiusMeters, 50000)));
    if (keyword) url.searchParams.set("keyword", keyword);
    url.searchParams.set("key", key);
    if (pageToken) url.searchParams.set("pagetoken", pageToken);

    const res = await fetch(url.toString());
    const data: PlacesNearbyResult = await res.json();

    if (data.status === "ZERO_RESULTS") break;
    if (data.status !== "OK") {
      throw new Error(
        `Google Places error: ${data.status}${
          data.error_message ? " - " + data.error_message : ""
        }`
      );
    }

    all.push(...data.results);
    pageToken = data.next_page_token;
    guard++;

    // next_page_token needs a short delay before it becomes valid
    if (pageToken && all.length < MAX_RESULTS) {
      await new Promise((r) => setTimeout(r, 2200));
    }
  } while (pageToken && all.length < MAX_RESULTS && guard < 3);

  return all.slice(0, MAX_RESULTS);
}

async function placeDetails(placeId: string, key: string) {
  const url = new URL("https://maps.googleapis.com/maps/api/place/details/json");
  url.searchParams.set("place_id", placeId);
  url.searchParams.set(
    "fields",
    "formatted_phone_number,formatted_address,website"
  );
  url.searchParams.set("key", key);
  const res = await fetch(url.toString());
  const data: PlaceDetailsResult = await res.json();
  return data.result ?? {};
}

export async function POST(req: NextRequest) {
  try {
    const body: SearchRequestBody = await req.json();
    const { location, radiusMiles, keyword, googleKey } = body;

    if (!googleKey) {
      return NextResponse.json(
        { error: "Missing Google Maps API key. Add it in Settings." },
        { status: 400 }
      );
    }
    if (!location) {
      return NextResponse.json({ error: "Missing location." }, { status: 400 });
    }

    const { lat, lng } = await geocode(location, googleKey);
    const radiusMeters = (radiusMiles || 5) * MILES_TO_METERS;

    const rawResults = await nearbySearch(
      lat,
      lng,
      radiusMeters,
      keyword,
      googleKey
    );

    // Fetch details (phone/website/full address) in parallel batches
    const businesses: Business[] = [];
    const BATCH = 10;
    for (let i = 0; i < rawResults.length; i += BATCH) {
      const batch = rawResults.slice(i, i + BATCH);
      const details = await Promise.all(
        batch.map((r) => placeDetails(r.place_id, googleKey).catch(() => ({})))
      );
      batch.forEach((r, idx) => {
        const d = details[idx] as PlaceDetailsResult["result"];
        businesses.push({
          placeId: r.place_id,
          name: r.name,
          address: d?.formatted_address || r.vicinity || "",
          phone: d?.formatted_phone_number || null,
          category: (r.types || [])
            .filter((t) => !["point_of_interest", "establishment"].includes(t))
            .slice(0, 2)
            .join(", ") || (r.types || [])[0] || "business",
          rating: r.rating ?? null,
          ratingCount: r.user_ratings_total ?? null,
          website: d?.website || null,
          lat: r.geometry.location.lat,
          lng: r.geometry.location.lng,
        });
      });
    }

    return NextResponse.json({ businesses, center: { lat, lng } });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
