export interface ApiKeys {
  googleKey: string;
  anthropicKey: string;
}

const STORAGE_KEY = "leadfinder_api_keys";

export function loadKeys(): ApiKeys {
  if (typeof window === "undefined") return { googleKey: "", anthropicKey: "" };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { googleKey: "", anthropicKey: "" };
    return JSON.parse(raw);
  } catch {
    return { googleKey: "", anthropicKey: "" };
  }
}

export function saveKeys(keys: ApiKeys) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
}
