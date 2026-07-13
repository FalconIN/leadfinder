export interface BusinessCandidate {
  osmId: string;
  name: string;
  address: string;
  phone: string | null;
  category: string;
  website: string | null;
  lat: number;
  lng: number;
}

export interface LookupRequestBody {
  name: string;
}

export interface BriefRequestBody {
  business: {
    name: string;
    category: string;
    address: string;
    phone: string | null;
    website: string | null;
  };
  reviewsText: string;
  anthropicKey: string;
}
