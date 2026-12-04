import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { ContentStackParamList } from "../navigation/types";
import type { ReviewMediaType, NormalizedItem } from "../types/tmdb";
import type { BookSummary } from "../types/books";
import type { ComicSummary } from "../types/comics";
import { posterUrl } from "./tmdb";
import { bookCoverUrl } from "./book-utils";

export function normalizeReviewMediaType(value: unknown): ReviewMediaType {
  return value === "game" ? "game" : value === "book" ? "book" : value === "comic" ? "comic" : value === "tv" ? "tv" : "movie";
}

export function catalogPosterUrl(mediaType: ReviewMediaType, posterPath: string | null | undefined, size: "w200" | "w342" | "w500" = "w342"): string | null {
  if (mediaType === "game") return posterPath ?? null;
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
  overview?: string | null;
  backdropPath?: string | null;
  voteCount?: number | null;
  genreIds?: number[];
  originalLanguage?: string;
  isAnime?: boolean;
  book?: Partial<BookSummary>;
  comic?: Partial<ComicSummary>;
}

export function pushCatalogDetail(navigation: any, routeName: string, params: any) {
  const target = typeof document !== 'undefined' ? navigation.getParent?.()?.getParent?.() ?? navigation : navigation;
  target.push(routeName, params);
}

export function openCatalogItem(
  navigation: NativeStackNavigationProp<ContentStackParamList>,
  item: CatalogItemLink,
) {
  if (item.mediaType === "game") { pushCatalogDetail(navigation, "GameDetail", { id: item.mediaId }); return; }
  if (item.mediaType === "comic") {
    pushCatalogDetail(navigation, "ComicDetail", { id: item.mediaId });
    return;
  }
  if (item.mediaType === "book") {
    pushCatalogDetail(navigation, "BookDetail", { workId: item.mediaId });
    return;
  }

  pushCatalogDetail(navigation, "Detail", { mediaType: item.mediaType, id: item.mediaId });
}
