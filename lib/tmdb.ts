import {
  RawMovie,
  RawTV,
  NormalizedItem,
  DetailResult,
  Genre,
  SeasonDetail,
  MediaType,
} from '../types/tmdb';
import { createTRPCClient } from '@/lib/trpc';
import { resolveMediaUrl } from './media-url';
import { isAnimeItem, TMDB_ANIME_GENRE_ID } from './media-categories';
import { readPersistentCache, writePersistentCache } from './persistent-cache';

// TMDB is a public read-only API proxy. Do not attach cross-site cookies or auth headers
// to GitHub Pages -> Render requests; this avoids credentialed-CORS and preflight failures.
const tmdbClient = createTRPCClient({ credentials: 'omit', includeAuth: false });
export const IMG_BASE = 'https://image.tmdb.org/t/p/';

export const posterUrl = (path: string | null, size: 'w200' | 'w342' | 'w500' = 'w342') =>
  path ? `${IMG_BASE}${size}${path}` : null;

export const backdropUrl = (path: string | null, size: 'w780' | 'w1280' | 'original' = 'w780') =>
  path ? `${IMG_BASE}${size}${path}` : null;

export const profileUrl = (path: string | null, size: 'w185' = 'w185') =>
  path
    ? (/^https?:\/\//i.test(path) || /^\/manus-storage\//i.test(path)
      ? resolveMediaUrl(path) ?? null
      : `${IMG_BASE}${size}${path}`)
    : null;

async function tmdbGet<T = any>(path: string, params: Record<string, string | number | boolean> = {}): Promise<T> {
  return (await tmdbClient.tmdb.get.query({ path, params })) as T;
}

export function normalizeMovie(m: RawMovie): NormalizedItem {
  const genreIds = m.genre_ids ?? m.genres?.map((g) => g.id) ?? [];
  return {
    id: m.id,
    mediaType: 'movie',
    title: m.title,
    overview: m.overview,
    posterPath: m.poster_path,
    backdropPath: m.backdrop_path,
    date: m.release_date,
    voteAverage: m.vote_average,
    voteCount: m.vote_count,
    popularity: m.popularity ?? 0,
    genreIds,
    originalLanguage: m.original_language,
    isAnime: isAnimeItem(genreIds, m.original_language),
  };
}

export function normalizeTV(t: RawTV): NormalizedItem {
  const genreIds = t.genre_ids ?? t.genres?.map((g) => g.id) ?? [];
  return {
    id: t.id,
    mediaType: 'tv',
    title: t.name,
    overview: t.overview,
    posterPath: t.poster_path,
    backdropPath: t.backdrop_path,
    date: t.first_air_date,
    voteAverage: t.vote_average,
    voteCount: t.vote_count,
    popularity: t.popularity ?? 0,
    genreIds,
    originalLanguage: t.original_language,
    isAnime: isAnimeItem(genreIds, t.original_language),
  };
}

function normalizeAny(item: any): NormalizedItem | null {
  const mt = item.media_type ?? (item.title ? 'movie' : item.name ? 'tv' : null);
  if (mt === 'movie') return normalizeMovie(item);
  if (mt === 'tv') return normalizeTV(item);
  return null;
}

export interface FeedPage {
  results: NormalizedItem[];
  page: number;
  totalPages: number;
}

export async function fetchTrendingAll(page = 1): Promise<FeedPage> {
  const data = await tmdbGet('/trending/all/day', { page });
  return {
    results: data.results.map(normalizeAny).filter(Boolean) as NormalizedItem[],
    page: data.page,
    totalPages: Math.min(data.total_pages, 500),
  };
}

async function fetchMixedPopularPage(
  primaryLoader: () => Promise<FeedPage>,
  animeLoader: () => Promise<FeedPage>,
  mediaType: 'movie' | 'tv',
  page: number,
): Promise<FeedPage> {
  const [primaryResult, animeResult] = await Promise.allSettled([
    primaryLoader(),
    animeLoader(),
  ]);
  const available = [primaryResult, animeResult]
    .filter((result): result is PromiseFulfilledResult<FeedPage> => result.status === 'fulfilled')
    .map((result) => result.value);

  if (available.length === 0) {
    throw primaryResult.status === 'rejected' ? primaryResult.reason : (animeResult as PromiseRejectedResult).reason;
  }

  const unique = new Map<string, NormalizedItem>();
  for (const source of available) {
    for (const item of source.results ?? []) {
      if (item?.mediaType === mediaType && Number.isFinite(item.id)) {
        unique.set(`${item.mediaType}:${item.id}`, item);
      }
    }
  }

  let results = Array.from(unique.values()).sort(
    (a, b) => (b.popularity ?? 0) - (a.popularity ?? 0) || (b.voteCount ?? 0) - (a.voteCount ?? 0),
  );
  let totalPages = Math.max(...available.map((source) => source.totalPages ?? 1));

  // If both popular sources return empty data (or one source fails while the
  // other is empty), recover from TMDB's all-media trending feed.
  if (results.length === 0) {
    try {
      const trending = await fetchTrendingAll(page);
      results = trending.results.filter((item) => item.mediaType === mediaType);
      totalPages = Math.max(totalPages, trending.totalPages);
    } catch (error) {
      console.warn(`[TMDB] ${mediaType} mixed-feed fallback failed`, error);
    }
  }

  if (results.length === 0) {
    throw new Error(`TMDB returned no ${mediaType} results for this category.`);
  }

  return { results, page, totalPages };
}

export async function fetchMovieList(
  list: 'popular' | 'top_rated' | 'now_playing' | 'upcoming',
  page = 1
): Promise<FeedPage> {
  const data = await tmdbGet(`/movie/${list}`, { page });
  return {
    results: data.results.map(normalizeMovie),
    page: data.page,
    totalPages: Math.min(data.total_pages, 500),
  };
}

export async function fetchTVList(
  list: 'popular' | 'top_rated' | 'on_the_air' | 'airing_today',
  page = 1
): Promise<FeedPage> {
  const data = await tmdbGet(`/tv/${list}`, { page });
  return {
    results: data.results.map(normalizeTV),
    page: data.page,
    totalPages: Math.min(data.total_pages, 500),
  };
}

export async function fetchAnime(kind: 'movie' | 'tv', page = 1): Promise<FeedPage> {
  const data = await tmdbGet(`/discover/${kind}`, {
    page,
    with_genres: TMDB_ANIME_GENRE_ID,
    with_original_language: 'ja',
    // Keep children's/family animation out of the anime rows while still
    // excluding adult-only explicit titles from the catalog.
    without_genres: kind === 'tv' ? '10751,10762' : '10751',
    include_adult: false,
    sort_by: 'popularity.desc',
  });
  return {
    results: data.results.map(kind === 'movie' ? normalizeMovie : normalizeTV),
    page: data.page,
    totalPages: Math.min(data.total_pages, 500),
  };
}

export async function fetchGenreList(kind: 'movie' | 'tv', genreId: number, page = 1): Promise<FeedPage> {
  return fetchDiscover(kind, { genreId }, page);
}

export type DiscoverFilters = {
  genreId?: number;
  year?: number;
  minRating?: number;
  maxRating?: number;
};

export async function fetchDiscover(kind: 'movie' | 'tv', filters: DiscoverFilters = {}, page = 1): Promise<FeedPage> {
  const params: Record<string, string | number | boolean> = {
    page,
    sort_by: 'popularity.desc',
    include_adult: false,
  };
  if (filters.genreId) params.with_genres = filters.genreId;
  if (filters.minRating !== undefined) params['vote_average.gte'] = filters.minRating;
  if (filters.maxRating !== undefined) params['vote_average.lte'] = filters.maxRating;
  if (filters.year && kind === 'movie') params.primary_release_year = filters.year;
  if (filters.year && kind === 'tv') params.first_air_date_year = filters.year;

  const data = await tmdbGet(`/discover/${kind}`, params);
  return {
    results: data.results.map(kind === 'movie' ? normalizeMovie : normalizeTV),
    page: data.page,
    totalPages: Math.min(data.total_pages, 500),
  };
}

export async function fetchGenres(kind: 'movie' | 'tv'): Promise<Genre[]> {
  const data = await tmdbGet(`/genre/${kind}/list`);
  return data.genres;
}

export async function searchMulti(query: string, page = 1): Promise<FeedPage> {
  if (!query.trim()) return { results: [], page: 1, totalPages: 0 };
  const data = await tmdbGet('/search/multi', { query, page, include_adult: 'false' });
  return {
    results: data.results.map(normalizeAny).filter(Boolean) as NormalizedItem[],
    page: data.page,
    totalPages: Math.min(data.total_pages, 500),
  };
}

export interface ReviewPage {
  results: import('../types/tmdb').TMDBReview[];
  page: number;
  totalPages: number;
  totalResults: number;
}

function mapReview(review: any) {
  return {
    id: String(review.id),
    author: review.author ?? 'TMDB user',
    authorUsername: review.author_details?.username ?? '',
    authorAvatarPath: review.author_details?.avatar_path ?? null,
    rating: typeof review.author_details?.rating === 'number' ? review.author_details.rating : null,
    content: review.content ?? '',
    createdAt: review.created_at ?? '',
    updatedAt: review.updated_at ?? review.created_at ?? '',
    url: review.url ?? '',
  };
}

export async function fetchReviews(mediaType: MediaType, id: number, page = 1): Promise<ReviewPage> {
  const data = await tmdbGet(`/${mediaType}/${id}/reviews`, { page });
  return {
    results: (data.results ?? []).map(mapReview),
    page: data.page ?? page,
    totalPages: Math.min(data.total_pages ?? 1, 20),
    totalResults: data.total_results ?? 0,
  };
}

export async function fetchDetail(mediaType: MediaType, id: number): Promise<DetailResult> {
  let data: any;
  try {
    // TMDB's appended resources can occasionally fail as a group. Retry the
    // core title endpoint so a valid film/series page is not lost with them.
    data = await tmdbGet(`/${mediaType}/${id}`, {
      append_to_response: 'credits,videos,similar,reviews',
    });
  } catch (appendError) {
    try {
      data = await tmdbGet(`/${mediaType}/${id}`);
    } catch {
      throw appendError;
    }
  }
  const base = mediaType === 'movie' ? normalizeMovie(data) : normalizeTV(data);
  const cast = (data.credits?.cast ?? []).slice(0, 20);
  const crew = (data.credits?.crew ?? []).filter((c: any) =>
    ['Director', 'Creator', 'Executive Producer', 'Writer'].includes(c.job)
  );
  const videos = (data.videos?.results ?? []).filter((v: any) => v.site === 'YouTube');
  const similar = (data.similar?.results ?? [])
    .map((s: any) => (mediaType === 'movie' ? normalizeMovie(s) : normalizeTV(s)))
    .slice(0, 20);
  const reviews = (data.reviews?.results ?? []).slice(0, 8).map(mapReview);

  const result: DetailResult = {
    ...base,
    genres: data.genres ?? [],
    runtimeMinutes: mediaType === 'movie' ? data.runtime ?? null : data.episode_run_time?.[0] ?? null,
    tagline: data.tagline ?? '',
    status: data.status ?? '',
    cast,
    crew,
    videos,
    similar,
    seasons: mediaType === 'tv' ? data.seasons ?? [] : [],
    numberOfSeasons: data.number_of_seasons ?? 0,
    numberOfEpisodes: data.number_of_episodes ?? 0,
    reviews,
  };
  void writePersistentCache(`tmdb-detail:v2:${mediaType}:${id}`, result);
  return result;
}

export function readCachedDetail(mediaType: MediaType, id: number) {
  // v2 deliberately bypasses legacy partial caches that previously counted as
  // a successful detail load and could leave the screen showing an empty shell.
  return readPersistentCache<Partial<DetailResult>>(`tmdb-detail:v2:${mediaType}:${id}`).then((cached) => {
    if (
      !cached ||
      cached.id !== id ||
      cached.mediaType !== mediaType ||
      typeof cached.title !== 'string' ||
      !cached.title.trim() ||
      !Array.isArray(cached.genreIds) ||
      !Array.isArray(cached.genres) ||
      !Array.isArray(cached.cast) ||
      !Array.isArray(cached.crew) ||
      !Array.isArray(cached.videos) ||
      !Array.isArray(cached.similar) ||
      !Array.isArray(cached.seasons) ||
      !Array.isArray(cached.reviews)
    ) return null;

    return cached as DetailResult;
  });
}

export async function fetchSeasonDetail(tvId: number, seasonNumber: number): Promise<SeasonDetail> {
  const data = await tmdbGet(`/tv/${tvId}/season/${seasonNumber}`);
  return data;
}

export async function fetchPersonCredits(personId: number) {
  const data = await tmdbGet(`/person/${personId}/combined_credits`);
  const items = (data.cast ?? [])
    .map((c: any) => normalizeAny({ ...c, media_type: c.media_type }))
    .filter(Boolean) as NormalizedItem[];
  return items;
}

export async function fetchPersonDetail(personId: number) {
  return tmdbGet(`/person/${personId}`);
}

export type FeedDescriptor =
  | { kind: 'trending' }
  | { kind: 'movieList'; list: 'popular' | 'top_rated' | 'now_playing' | 'upcoming' }
  | { kind: 'tvList'; list: 'popular' | 'top_rated' | 'on_the_air' | 'airing_today' }
  | { kind: 'anime'; media: 'movie' | 'tv' }
  | { kind: 'moviesAndAnime' }
  | { kind: 'seriesAndAnime' }
  | { kind: 'genre'; media: 'movie' | 'tv'; genreId: number };

function catalogFeedCacheKey(descriptor: FeedDescriptor, page: number) {
  return `catalog-feed:v1:${JSON.stringify(descriptor)}:${page}`;
}

export function readCachedFeedPage(descriptor: FeedDescriptor, page: number) {
  return readPersistentCache<FeedPage>(catalogFeedCacheKey(descriptor, page));
}

export async function fetchFeedPage(descriptor: FeedDescriptor, page: number): Promise<FeedPage> {
  const cacheKey = catalogFeedCacheKey(descriptor, page);
  try {
    let result: FeedPage;
    switch (descriptor.kind) {
      case 'trending':
        result = await fetchTrendingAll(page);
        break;
      case 'movieList':
        result = await fetchMovieList(descriptor.list, page);
        break;
      case 'tvList':
        result = await fetchTVList(descriptor.list, page);
        break;
      case 'anime':
        result = await fetchAnime(descriptor.media, page);
        break;
      case 'moviesAndAnime':
        result = await fetchMixedPopularPage(
          () => fetchMovieList('popular', page),
          () => fetchAnime('movie', page),
          'movie',
          page,
        );
        break;
      case 'seriesAndAnime':
        result = await fetchMixedPopularPage(
          () => fetchTVList('popular', page),
          () => fetchAnime('tv', page),
          'tv',
          page,
        );
        break;
      case 'genre':
        result = await fetchGenreList(descriptor.media, descriptor.genreId, page);
        break;
    }
    if (result.results.length) void writePersistentCache(cacheKey, result);
    return result;
  } catch (error) {
    const cached = await readPersistentCache<FeedPage>(cacheKey);
    if (cached?.results?.length) return cached;
    throw error;
  }
}
