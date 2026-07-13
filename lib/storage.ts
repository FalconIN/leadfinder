export interface ApiKeys {
  anthropicKey: string;
}

const STORAGE_KEY = "leadfinder_api_keys";

export function loadKeys(): ApiKeys {
  if (typeof window === "undefined") return { anthropicKey: "" };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { anthropicKey: "" };
    const parsed = JSON.parse(raw);
    return { anthropicKey: parsed.anthropicKey || "" };
  } catch {
    return { anthropicKey: "" };
  }
}

export function saveKeys(keys: ApiKeys) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
}
