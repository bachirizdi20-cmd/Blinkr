import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { ContentStackParamList } from "../navigation/types";
import type { ReviewMediaType, NormalizedItem } from "../types/tmdb";
import type { BookSummary } from "../types/books";
import type { ComicSummary } from "../types/comics";
import { posterUrl } from "./tmdb";
import { bookCoverUrl } from "./book-utils";

export function normalizeReviewMediaType(value: unknown): ReviewMediaType {
  return value === "book" ? "book" : value === "comic" ? "comic" : value === "tv" ? "tv" : "movie";
}

export function catalogPosterUrl(mediaType: ReviewMediaType, posterPath: string | null | undefined, size: "w200" | "w342" | "w500" = "w342"): string | null {
  if (mediaType === "book") {
    return bookCoverUrl(posterPath);
  }
  return bookCoverUrl(posterPath) ?? posterUrl(posterPath ?? null, size);
}

export interface CatalogItemLink {
  mediaType: ReviewMediaType;
  mediaId: number;
  title?: string;
  posterPath?: string | null;
  date?: string | null;
  voteAverage?: number | null;
  voteCount?: number | null;
  overview?: string | null;
  backdropPath?: string | null;
  genreIds?: number[];
  originalLanguage?: string | null;
  isAnime?: boolean;
  popularity?: number | null;
  book?: Partial<BookSummary>;
  comic?: Partial<ComicSummary>;
}

export function openCatalogItem(
  navigation: NativeStackNavigationProp<ContentStackParamList>,
  item: CatalogItemLink,
) {
  if (item.mediaType === "comic") return;
  const targetNavigation = (typeof document !== "undefined"
    ? navigation.getParent()?.getParent()
    : navigation) as { navigate: (name: string, params?: object) => void };
  if (item.mediaType === "book") {
    const fallback: Partial<BookSummary> | undefined = item.book || item.title || item.posterPath || item.date ? {
      workId: item.mediaId,
      ...(item.title ? { title: item.title } : {}),
      ...(item.date ? { firstPublishYear: Number(item.date.slice(0, 4)) || null } : {}),
      coverUrl: item.posterPath ?? null,
      ...item.book,
    } : undefined;
    targetNavigation.navigate("BookDetail", { workId: item.mediaId });
    return;
  }

  const fallback: Partial<NormalizedItem> = {
    id: item.mediaId,
    mediaType: item.mediaType,
    title: item.title?.trim() || '',
    overview: item.overview ?? '',
    posterPath: item.posterPath ?? null,
    backdropPath: item.backdropPath ?? null,
    date: item.date ?? '',
    voteAverage: Number.isFinite(item.voteAverage) ? Number(item.voteAverage) : 0,
    voteCount: Number.isFinite(item.voteCount) ? Number(item.voteCount) : 0,
    genreIds: Array.isArray(item.genreIds) ? item.genreIds : [],
    originalLanguage: item.originalLanguage ?? '',
    isAnime: item.isAnime ?? false,
    popularity: Number.isFinite(item.popularity) ? Number(item.popularity) : 0,
  };
  targetNavigation.navigate("Detail", { mediaType: item.mediaType, id: item.mediaId });
}
