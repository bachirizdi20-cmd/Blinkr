const API_BASE = "https://humansofhistory.com/api/v1";
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 160;
const cache = new Map<string, { expiresAt: number; value: unknown }>();
const pending = new Map<string, Promise<unknown>>();

export class HumansOfHistoryError extends Error {
  constructor(message: string, readonly status: number | null = null) {
    super(message);
    this.name = "HumansOfHistoryError";
  }
}

function cached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) { cache.delete(key); return null; }
  cache.delete(key);
  cache.set(key, entry);
  return entry.value as T;
}

function putCache(key: string, value: unknown) {
  if (cache.size >= MAX_CACHE_ENTRIES && !cache.has(key)) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function request<T>(path: string): Promise<T> {
  const key = path;
  const hit = cached<T>(key);
  if (hit !== null) return hit;
  const existing = pending.get(key);
  if (existing) return existing as Promise<T>;
  const task = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9_000);
    try {
      const response = await fetch(`${API_BASE}${path}`, {
        headers: { Accept: "application/json", "User-Agent": "Blinkr/1.0 (historical discovery)" },
        signal: controller.signal,
      });
      if (!response.ok) throw new HumansOfHistoryError(
        response.status === 404 ? "لم نعثر على هذه الشخصية." :
        response.status === 429 ? "وصلنا إلى الحد المؤقت لطلبات الأرشيف. حاول بعد قليل." :
        "تعذر الاتصال بأرشيف Humans of History.",
        response.status,
      );
      const body = await response.json() as T;
      putCache(key, body);
      return body;
    } catch (error) {
      if (error instanceof HumansOfHistoryError) throw error;
      if (error instanceof Error && error.name === "AbortError") throw new HumansOfHistoryError("انتهت مهلة الاتصال بالأرشيف.");
      throw new HumansOfHistoryError("تعذر الاتصال بأرشيف Humans of History.");
    } finally {
      clearTimeout(timeout);
      pending.delete(key);
    }
  })();
  pending.set(key, task);
  return task;
}

export type HistoryPerson = {
  id?: string | number;
  slug: string;
  name: string;
  description?: string;
  summary?: string;
  era?: string;
  occupation?: string | string[];
  categories?: unknown[];
  portrait?: string;
  image?: string;
  url: string;
  [key: string]: unknown;
};

function unwrapPeople(value: unknown): HistoryPerson[] {
  if (Array.isArray(value)) return value as HistoryPerson[];
  if (!value || typeof value !== "object") return [];
  const body = value as Record<string, unknown>;
  for (const key of ["people", "results", "items", "data"]) {
    const candidate = body[key];
    if (Array.isArray(candidate)) return candidate as HistoryPerson[];
    if (candidate && typeof candidate === "object") {
      const nested = candidate as Record<string, unknown>;
      for (const nestedKey of ["people", "results", "items"]) {
        if (Array.isArray(nested[nestedKey])) return nested[nestedKey] as HistoryPerson[];
      }
    }
  }
  return [];
}

function normalizePerson(person: HistoryPerson): HistoryPerson {
  const slug = typeof person.slug === "string" ? person.slug : String(person.id ?? "");
  const name = typeof person.name === "string" ? person.name : typeof person.title === "string" ? person.title : "شخصية تاريخية";
  return {
    ...person,
    slug,
    name,
    summary: typeof person.summary === "string" ? person.summary : typeof person.description === "string" ? person.description : "",
    url: `https://humansofhistory.com/person/${encodeURIComponent(slug)}`,
  };
}

export async function searchHistoryPeople(input: { query?: string; era?: string; occupation?: string; category?: string; page: number; limit: number }) {
  const params = new URLSearchParams({ page: String(input.page), limit: String(input.limit) });
  if (input.query) params.set("q", input.query);
  if (input.era) params.set("era", input.era);
  if (input.occupation) params.set("occupation", input.occupation);
  if (input.category) params.set("category", input.category);
  const raw = await request<unknown>(`/people?${params.toString()}`);
  return { results: unwrapPeople(raw).map(normalizePerson), page: input.page, limit: input.limit };
}

export async function getHistoryPerson(slug: string) {
  const raw = await request<unknown>(`/person/${encodeURIComponent(slug)}`);
  const body = raw && typeof raw === "object" && "person" in raw
    ? (raw as { person: unknown }).person : raw;
  if (!body || typeof body !== "object") throw new HumansOfHistoryError("بيانات الشخصية غير متاحة.", 404);
  return normalizePerson(body as HistoryPerson);
}
