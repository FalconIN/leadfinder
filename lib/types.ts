export type WebsiteStatus = "none" | "weak" | "good" | "unknown";

export interface Business {
  placeId: string;
  name: string;
  address: string;
  phone: string | null;
  category: string;
  rating: number | null;
  ratingCount: number | null;
  website: string | null;
  lat: number;
  lng: number;

  // filled in by /api/analyze
  websiteStatus?: WebsiteStatus;
  summary?: string;
  pitch?: string;
  analyzed?: boolean;
  analyzeError?: string;
}

export interface SearchRequestBody {
  location: string;
  radiusMiles: number;
  keyword: string;
  googleKey: string;
}

export interface AnalyzeRequestBody {
  businesses: Business[];
  anthropicKey: string;
}
