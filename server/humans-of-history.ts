const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 240;
const cache = new Map<string, { expiresAt: number; value: unknown }>();
const pending = new Map<string, Promise<unknown>>();
const WIKIS = ["en", "ar"] as const;

type WikiLang = (typeof WIKIS)[number];
type WikiSearchPage = {
  id: number;
  key: string;
  title: string;
  description?: string | null;
  excerpt?: string;
  thumbnail?: { url?: string; width?: number; height?: number } | null;
};
type WikiSearchResponse = { pages?: WikiSearchPage[] };
type WikiSummary = {
  title?: string;
  displaytitle?: string;
  description?: string;
  extract?: string;
  thumbnail?: { source?: string; width?: number; height?: number };
  originalimage?: { source?: string; width?: number; height?: number };
  content_urls?: { desktop?: { page?: string } };
  lang?: string;
  dir?: string;
};

export type HistoryPerson = {
  id?: string | number;
  slug: string;
  name: string;
  title?: string;
  description?: string;
  summary?: string;
  portrait?: string;
  image?: string;
  era?: string;
  occupation?: string;
  url: string;
  imageSourceUrl?: string;
  language?: string;
  [key: string]: unknown;
};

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

async function request<T>(url: string): Promise<T> {
  const hit = cached<T>(url);
  if (hit !== null) return hit;
  const existing = pending.get(url);
  if (existing) return existing as Promise<T>;
  const task = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "Blinkr/1.0 (historical people discovery)" },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Wikimedia request failed: ${response.status}`);
      const body = await response.json() as T;
      putCache(url, body);
      return body;
    } finally {
      clearTimeout(timeout);
      pending.delete(url);
    }
  })();
  pending.set(url, task);
  return task;
}

function wikiBase(language: WikiLang) {
  return `https://${language}.wikipedia.org`;
}

function toPerson(page: WikiSearchPage, language: WikiLang): HistoryPerson {
  const slug = `${language}:${page.key}`;
  const portrait = page.thumbnail?.url
    ? (page.thumbnail.url.startsWith("//") ? `https:${page.thumbnail.url}` : page.thumbnail.url)
    : undefined;
  return {
    id: page.id,
    slug,
    name: page.title,
    title: page.title,
    description: page.description ?? "",
    summary: (page.excerpt ?? "").replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"),
    portrait,
    image: portrait,
    url: `${wikiBase(language)}/wiki/${encodeURIComponent(page.key)}`,
    imageSourceUrl: portrait ? "https://commons.wikimedia.org/" : undefined,
    language,
  };
}

export async function searchHistoryPeople(input: { query?: string; era?: string; occupation?: string; category?: string; page: number; limit: number }) {
  if (!input.query || input.query.trim().length < 2) return { results: [], page: input.page, limit: input.limit };
  const start = (input.page - 1) * input.limit;
  const requests = await Promise.allSettled(WIKIS.map(async (language) => {
    const params = new URLSearchParams({ q: input.query!.trim(), limit: String(Math.min(50, input.limit + start)) });
    const url = `${wikiBase(language)}/w/rest.php/v1/search/page?${params.toString()}`;
    const result = await request<WikiSearchResponse>(url);
    return (result.pages ?? []).map((page) => toPerson(page, language));
  }));
  const merged = requests.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  const unique = Array.from(new Map(merged.map((person) => [person.name.toLocaleLowerCase(), person])).values());
  const results = unique.slice(start, start + input.limit);
  if (!results.length && requests.every((result) => result.status === "rejected")) {
    throw new Error("تعذر الاتصال بمصادر ويكيبيديا المفتوحة.");
  }
  return { results, page: input.page, limit: input.limit };
}

export async function getHistoryPerson(slug: string) {
  const separator = slug.indexOf(":");
  const language = (separator > 0 ? slug.slice(0, separator) : "en") as WikiLang;
  const key = separator > 0 ? slug.slice(separator + 1) : slug;
  if (!WIKIS.includes(language) || !key) throw new Error("الشخصية غير صالحة.");
  const url = `${wikiBase(language)}/api/rest_v1/page/summary/${encodeURIComponent(key)}`;
  const summary = await request<WikiSummary>(url);
  const portrait = summary.originalimage?.source ?? summary.thumbnail?.source;
  const articleUrl = summary.content_urls?.desktop?.page ?? `${wikiBase(language)}/wiki/${encodeURIComponent(key)}`;
  return {
    id: key,
    slug,
    name: summary.title ?? summary.displaytitle ?? key.replace(/_/g, " "),
    title: summary.title ?? key,
    description: summary.description ?? "",
    summary: summary.extract ?? "",
    portrait,
    image: portrait,
    url: articleUrl,
    imageSourceUrl: portrait ? "https://commons.wikimedia.org/" : undefined,
    language,
    sections: summary.extract ? [{ heading: "نبذة", text: summary.extract }] : [],
    facts: [],
    sources: [{ title: "مقال ويكيبيديا", url: articleUrl }, ...(portrait ? [{ title: "مصدر الصور: Wikimedia Commons", url: "https://commons.wikimedia.org/" }] : [])],
  } satisfies HistoryPerson;
}
