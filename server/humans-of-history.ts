const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
const WIKIPEDIA_API = "https://en.wikipedia.org/api/rest_v1";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { expiresAt: number; value: unknown }>();
const pending = new Map<string, Promise<unknown>>();

export class HumansOfHistoryError extends Error {
  constructor(message: string, readonly status: number | null = null) {
    super(message);
    this.name = "HumansOfHistoryError";
  }
}

function readCache<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) { cache.delete(key); return null; }
  return entry.value as T;
}
function writeCache(key: string, value: unknown) {
  if (cache.size > 180) cache.delete(cache.keys().next().value as string);
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}
async function jsonRequest<T>(url: string): Promise<T> {
  const hit = readCache<T>(url);
  if (hit !== null) return hit;
  const existing = pending.get(url);
  if (existing) return existing as Promise<T>;
  const task = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "Api-User-Agent": "Blinkr/1.0 (historical people discovery)" },
        signal: controller.signal,
      });
      if (!response.ok) throw new HumansOfHistoryError(
        response.status === 429 ? "مصدر المعلومات مشغول مؤقتاً. حاول بعد قليل." :
        response.status === 404 ? "لم نعثر على هذه الشخصية." : "تعذر الاتصال بمصادر المعلومات المفتوحة.",
        response.status,
      );
      const data = await response.json() as T;
      writeCache(url, data);
      return data;
    } catch (error) {
      if (error instanceof HumansOfHistoryError) throw error;
      throw new HumansOfHistoryError(error instanceof Error && error.name === "AbortError" ? "انتهت مهلة الاتصال بمصدر المعلومات." : "تعذر الاتصال بمصادر المعلومات المفتوحة.");
    } finally {
      clearTimeout(timeout);
      pending.delete(url);
    }
  })();
  pending.set(url, task);
  return task;
}
type Entity = {
  id: string;
  labels?: Record<string, { value: string }>;
  descriptions?: Record<string, { value: string }>;
  claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: any } } }>>;
  sitelinks?: Record<string, { title: string }>;
};
function claimValue(entity: Entity, property: string): any {
  return entity.claims?.[property]?.[0]?.mainsnak?.datavalue?.value;
}
function claimText(entity: Entity, property: string): string | undefined {
  const value = claimValue(entity, property);
  if (!value) return undefined;
  if (typeof value === "string") return value;
  if (typeof value.time === "string") return value.time.replace(/^\+/, "").slice(0, 11);
  return undefined;
}
function isHuman(entity: Entity): boolean {
  const types = (entity.claims?.P31 ?? []).map((claim) => claim.mainsnak?.datavalue?.value?.id);
  return types.includes("Q5");
}
async function getEntities(ids: string[]): Promise<Record<string, Entity>> {
  if (!ids.length) return {};
  const params = new URLSearchParams({ action: "wbgetentities", ids: ids.join("|"), props: "labels|descriptions|claims|sitelinks", languages: "ar|en", sitefilter: "arwiki|enwiki", format: "json", origin: "*" });
  const body = await jsonRequest<{ entities?: Record<string, Entity> }>(`${WIKIDATA_API}?${params}`);
  return body.entities ?? {};
}
async function getWikipediaSummary(title: string, language: string): Promise<any | null> {
  try {
    const safeTitle = title.split(" ").map(encodeURIComponent).join("_");
    return await jsonRequest<any>(`https://${language}.wikipedia.org/api/rest_v1/page/summary/${safeTitle}`);
  } catch { return null; }
}
async function getCommonsImage(fileName?: string): Promise<{ url?: string; attribution?: string; license?: string; licenseUrl?: string; sourceUrl?: string } | null> {
  if (!fileName) return null;
  const params = new URLSearchParams({ action: "query", titles: fileName.startsWith("File:") ? fileName : `File:${fileName}`, prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: "900", format: "json", origin: "*" });
  try {
    const body = await jsonRequest<any>(`${COMMONS_API}?${params}`);
    const page = Object.values(body.query?.pages ?? {})[0] as any;
    const info = page?.imageinfo?.[0];
    if (!info) return null;
    const meta = info.extmetadata ?? {};
    const clean = (key: string) => String(meta[key]?.value ?? "").replace(/<[^>]*>/g, "").trim();
    return {
      url: info.thumburl ?? info.url,
      attribution: clean("Artist") || clean("Credit"),
      license: clean("LicenseShortName"),
      licenseUrl: meta.LicenseUrl?.value,
      sourceUrl: info.descriptionurl,
    };
  } catch { return null; }
}
async function normalizeEntity(entity: Entity, includeImageMetadata = false) {
  const arTitle = entity.sitelinks?.arwiki?.title;
  const enTitle = entity.sitelinks?.enwiki?.title;
  const summary = (arTitle ? await getWikipediaSummary(arTitle, "ar") : null)
    ?? (enTitle ? await getWikipediaSummary(enTitle, "en") : null);
  const imageFile = claimText(entity, "P18");
  const commonsImage = includeImageMetadata ? await getCommonsImage(imageFile) : null;
  const portrait = commonsImage?.url ?? summary?.thumbnail?.source;
  const label = entity.labels?.ar?.value ?? entity.labels?.en?.value ?? entity.id;
  const description = entity.descriptions?.ar?.value ?? entity.descriptions?.en?.value ?? "";
  const occupation = (entity.claims?.P106 ?? []).slice(0, 3).map((claim) => claim.mainsnak?.datavalue?.value?.id).filter(Boolean);
  const facts = [
    claimText(entity, "P569") ? { label: "الميلاد", value: claimText(entity, "P569") } : null,
    claimText(entity, "P570") ? { label: "الوفاة", value: claimText(entity, "P570") } : null,
    description ? { label: "التعريف", value: description } : null,
  ].filter(Boolean);
  const pageUrl = arTitle ? `https://ar.wikipedia.org/wiki/${encodeURIComponent(arTitle.replace(/ /g, "_"))}`
    : enTitle ? `https://en.wikipedia.org/wiki/${encodeURIComponent(enTitle.replace(/ /g, "_"))}`
    : `https://www.wikidata.org/wiki/${entity.id}`;
  return {
    id: entity.id, slug: entity.id, name: label,
    summary: summary?.extract ?? description,
    description, era: "", occupation: occupation.join(", "),
    portrait, image: portrait, url: pageUrl,
    facts, sections: [], sources: [
      { title: "Wikidata", url: `https://www.wikidata.org/wiki/${entity.id}` },
      ...(summary?.content_urls?.desktop?.page ? [{ title: "Wikipedia", url: summary.content_urls.desktop.page }] : []),
      ...(commonsImage?.sourceUrl ? [{ title: "مصدر الصورة على Wikimedia Commons", url: commonsImage.sourceUrl }] : []),
    ],
    imageAttribution: commonsImage?.attribution ?? "",
    imageLicense: commonsImage?.license ?? "",
    imageLicenseUrl: commonsImage?.licenseUrl ?? "",
    imageSourceUrl: commonsImage?.sourceUrl ?? "",
    wikipediaTitle: arTitle ?? enTitle ?? "",
  };
}
export async function searchHistoryPeople(input: { query?: string; era?: string; occupation?: string; category?: string; page: number; limit: number }) {
  const query = input.query?.trim();
  if (!query || query.length < 2) return { results: [], page: input.page, limit: input.limit };
  const params = new URLSearchParams({ action: "wbsearchentities", search: query, language: "ar", uselang: "ar", type: "item", limit: String(Math.min(input.limit * 2, 50)), format: "json", origin: "*" });
  const found = await jsonRequest<{ search?: Array<{ id: string }> }>(`${WIKIDATA_API}?${params}`);
  const entities = await getEntities((found.search ?? []).map((item) => item.id));
  const humans = Object.values(entities).filter(isHuman).slice(0, input.limit);
  const results = await Promise.all(humans.map(normalizeEntity));
  return { results, page: input.page, limit: input.limit };
}
export async function getHistoryPerson(id: string) {
  const entityId = id.trim().toUpperCase();
  if (!/^Q[1-9]\d*$/.test(entityId)) throw new HumansOfHistoryError("معرّف الشخصية غير صالح.", 404);
  const entities = await getEntities([entityId]);
  const entity = entities[entityId];
  if (!entity || !isHuman(entity)) throw new HumansOfHistoryError("لم نعثر على هذه الشخصية.", 404);
  return normalizeEntity(entity, true);
}
