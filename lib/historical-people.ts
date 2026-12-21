import { getApiBaseUrl } from '../constants/oauth';

export type HistoricalPerson = {
  id?: string | number;
  slug: string;
  name: string;
  summary?: string;
  description?: string;
  imageUrl?: string | null;
  imageCredit?: string | null;
  birthYear?: string | number | null;
  deathYear?: string | number | null;
  occupation?: string | null;
  era?: string | null;
  facts?: unknown[];
  sections?: unknown[];
  sources?: unknown[];
  connections?: unknown[];
  infobox?: Record<string, unknown> | null;
  sectionHeadings?: string[];
  raw?: Record<string, unknown>;
};

function firstString(...values: unknown[]): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim()) as string | undefined;
}

function normalizePerson(value: any): HistoricalPerson | null {
  if (!value || typeof value !== 'object') return null;
  const slug = firstString(value.slug, value.id);
  const name = firstString(value.name, value.title);
  if (!slug || !name) return null;
  const portrait = value.portrait && typeof value.portrait === 'object' ? value.portrait : null;
  const image = firstString(value.image_url, value.imageUrl, value.image, value.portrait_url, value.portraitUrl, portrait?.url, portrait?.src);
  const imageCredit = firstString(value.image_credit, value.imageCredit, value.portrait_credit, value.portraitCredit, portrait?.credit, portrait?.attribution);
  return {
    id: value.id,
    slug,
    name,
    summary: firstString(value.summary, value.description, value.excerpt, value.bio),
    description: firstString(value.description, value.summary, value.content),
    imageUrl: image ?? null,
    imageCredit: imageCredit ?? null,
    birthYear: value.birth_year ?? value.birthYear ?? value.born ?? null,
    deathYear: value.death_year ?? value.deathYear ?? value.died ?? null,
    occupation: firstString(value.occupation, value.profession, value.category),
    era: firstString(value.era),
    facts: Array.isArray(value.facts) ? value.facts : [],
    sections: Array.isArray(value.sections) ? value.sections : Array.isArray(value.article_sections) ? value.article_sections : [],
    sources: Array.isArray(value.sources) ? value.sources : Array.isArray(value.source_list) ? value.source_list : [],
    connections: Array.isArray(value.connections) ? value.connections : [],
    infobox: value.infobox && typeof value.infobox === 'object' ? value.infobox : null,
    sectionHeadings: Array.isArray(value.section_headings) ? value.section_headings : Array.isArray(value.sectionHeadings) ? value.sectionHeadings : [],
    raw: value,
  };
}

async function request(path: string) {
  const response = await fetch(`${getApiBaseUrl()}${path}`, { headers: { Accept: 'application/json' }, credentials: 'include' });
  if (!response.ok) throw new Error(response.status === 429 ? 'تم بلوغ حد الطلبات مؤقتاً. حاول بعد قليل.' : 'تعذر الاتصال بمصدر الشخصيات.');
  return response.json();
}

export async function searchHistoricalPeople(query = '', page = 1, limit = 20): Promise<HistoricalPerson[]> {
  const params = new URLSearchParams({ page: String(page), limit: String(Math.min(limit, 25)) });
  if (query.trim()) params.set('q', query.trim());
  const payload = await request(`/api/historical/people?${params.toString()}`);
  const rows = Array.isArray(payload) ? payload : payload.people ?? payload.results ?? payload.records ?? payload.items ?? payload.data?.people ?? payload.data?.results ?? payload.data?.records ?? payload.data?.items ?? payload.data ?? [];
  return Array.isArray(rows) ? rows.map(normalizePerson).filter(Boolean) as HistoricalPerson[] : [];
}

export async function getHistoricalPerson(slug: string): Promise<HistoricalPerson> {
  const payload = await request(`/api/historical/person/${encodeURIComponent(slug)}`);
  const value = payload.person ?? payload.data?.person ?? payload.data ?? payload;
  const person = normalizePerson(value);
  if (!person) throw new Error('بيانات هذه الشخصية غير مكتملة من المصدر.');
  return person;
}
