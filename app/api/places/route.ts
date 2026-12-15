import { NextRequest, NextResponse } from "next/server";

const KEY = process.env.GOOGLE_MAPS_KEY ?? process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;

interface CacheItem {
  data: unknown;
  expires: number;
}
const placesCache = new Map<string, CacheItem>();
const MAX_CACHE_ENTRIES = 500;

function getCached(key: string): unknown | null {
  const item = placesCache.get(key);
  if (!item) return null;
  if (Date.now() > item.expires) {
    placesCache.delete(key);
    return null;
  }
  return item.data;
}

function setCache(key: string, data: unknown, ttlMs: number) {
  if (placesCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = placesCache.keys().next().value;
    if (oldestKey) placesCache.delete(oldestKey);
  }
  placesCache.set(key, { data, expires: Date.now() + ttlMs });
}

export async function GET(req: NextRequest) {
  if (!KEY) return NextResponse.json({ error: "API key missing" }, { status: 500 });

  const { searchParams } = req.nextUrl;
  const type = searchParams.get("type");

  let url = "";
  let cacheKey = "";
  let ttlMs = 30 * 60 * 1000; // 30 min default

  if (type === "autocomplete") {
    const input = (searchParams.get("input") ?? "").trim().toLowerCase();
    if (!input) return NextResponse.json({ predictions: [] });
    cacheKey = `ac_${input}`;
    ttlMs = 60 * 60 * 1000; // 1 hour for autocomplete
    url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(input)}&language=ar&components=country:sa&key=${KEY}`;
  } else if (type === "details") {
    const place_id = (searchParams.get("place_id") ?? "").trim();
    if (!place_id) return NextResponse.json({ error: "missing place_id" }, { status: 400 });
    cacheKey = `dt_${place_id}`;
    ttlMs = 7 * 24 * 60 * 60 * 1000; // 7 days for place details
    url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(place_id)}&fields=geometry,formatted_address,address_components,plus_code&language=ar&key=${KEY}`;
  } else {
    return NextResponse.json({ error: "invalid type" }, { status: 400 });
  }

  const cached = getCached(cacheKey);
  if (cached) {
    return NextResponse.json(cached);
  }

  try {
    const res = await fetch(url);
    const data = await res.json();
    if (res.ok && data.status === "OK") {
      setCache(cacheKey, data, ttlMs);
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "upstream error" }, { status: 502 });
  }
}
