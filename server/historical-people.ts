import type { Express, Request, Response } from "express";

const API_BASE = "https://humansofhistory.com/api/v1";
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_UPSTREAM_REQUESTS_PER_MINUTE = 15;
const cache = new Map<string, { expiresAt: number; body: unknown }>();
let requestWindowStartedAt = Date.now();
let requestsInWindow = 0;

function readCache(key: string) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.body;
}

function writeCache(key: string, body: unknown) {
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, body });
  if (cache.size > 300) {
    const now = Date.now();
    for (const [cacheKey, entry] of cache) if (entry.expiresAt <= now) cache.delete(cacheKey);
    while (cache.size > 300) cache.delete(cache.keys().next().value as string);
  }
}

async function fetchArchive(path: string, res: Response) {
  const cached = readCache(path);
  if (cached !== undefined) {
    res.setHeader("X-Blinkr-Cache", "HIT");
    res.json(cached);
    return;
  }

  const now = Date.now();
  if (now - requestWindowStartedAt >= 60_000) {
    requestWindowStartedAt = now;
    requestsInWindow = 0;
  }
  if (requestsInWindow >= MAX_UPSTREAM_REQUESTS_PER_MINUTE) {
    res.status(429).json({ error: "Historical archive is temporarily busy. Please retry shortly." });
    return;
  }
  requestsInWindow += 1;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      res.status(response.status === 404 ? 404 : response.status === 429 ? 429 : 502)
        .json({ error: response.status === 429 ? "Historical archive rate limit reached." : "Historical archive request failed." });
      return;
    }
    writeCache(path, body);
    res.setHeader("X-Blinkr-Cache", "MISS");
    res.json(body);
  } catch (error) {
    res.status(error instanceof Error && error.name === "AbortError" ? 504 : 502)
      .json({ error: "Historical archive is temporarily unavailable." });
  } finally {
    clearTimeout(timeout);
  }
}

export function registerHistoricalPeopleRoutes(app: Express) {
  app.get("/api/historical/people", (req: Request, res: Response) => {
    const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 120) : "";
    const page = Math.max(1, Math.min(1000, Number(req.query.page) || 1));
    const limit = Math.max(1, Math.min(25, Number(req.query.limit) || 20));
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (query) params.set("q", query);
    void fetchArchive(`/people?${params.toString()}`, res);
  });

  app.get("/api/historical/person/:slug", (req: Request, res: Response) => {
    const slug = String(req.params.slug ?? "").trim();
    if (!/^[a-zA-Z0-9-]{1,120}$/.test(slug)) {
      res.status(400).json({ error: "Invalid historical person slug." });
      return;
    }
    void fetchArchive(`/person/${encodeURIComponent(slug)}`, res);
  });
}
