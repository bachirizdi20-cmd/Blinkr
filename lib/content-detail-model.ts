import type { BookSummary } from '../types/books';
import type { DetailResult } from '../types/tmdb';

export type ContentDetailKind = 'book' | 'movie' | 'tv';

/**
 * Stable presentation contract shared by book, movie and TV detail pages.
 * Provider-specific fields stay in their source screens; only common display
 * data crosses this boundary.
 */
export interface ContentDetailModel {
  id: number;
  kind: ContentDetailKind;
  title: string;
  description: string;
  posterUri: string | null;
  backdropUri: string | null;
  metadata: string[];
  scoreText: string | null;
  scoreLabel?: string;
}

export function createBookContentDetailModel(book: Partial<BookSummary>, workId: number): ContentDetailModel {
  const metadata = [
    book.firstPublishYear ? `سنة النشر ${book.firstPublishYear}` : book.firstPublishDate ?? null,
    book.pageCount ? `${book.pageCount} صفحة` : null,
    book.isbn ? `ISBN ${book.isbn}` : null,
  ].filter((value): value is string => Boolean(value));

  return {
    id: workId,
    kind: 'book',
    title: book.title?.trim() || 'كتاب',
    description: book.description ?? '',
    posterUri: book.coverUrl ?? null,
    backdropUri: book.coverUrl ?? null,
    metadata,
    scoreText: book.ratingsAverage != null && (book.ratingsCount ?? 0) > 0
      ? `${book.ratingsAverage.toFixed(1)} / 5`
      : null,
    scoreLabel: (book.ratingsCount ?? 0) > 0
      ? `Hardcover · ${Number(book.ratingsCount).toLocaleString('ar')} تقييم`
      : undefined,
  };
}

function formatRuntime(minutes: number | null): string | null {
  if (!minutes) return null;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours > 0
    ? `${hours.toLocaleString('ar')} س ${remainder.toLocaleString('ar')} د`
    : `${remainder.toLocaleString('ar')} د`;
}

export function createMediaContentDetailModel(
  detail: DetailResult,
  images: { posterUri: string | null; backdropUri: string | null },
): ContentDetailModel {
  const year = detail.date ? detail.date.slice(0, 4) : '—';
  const duration = detail.mediaType === 'movie'
    ? formatRuntime(detail.runtimeMinutes)
    : `${Number(detail.numberOfSeasons ?? 0).toLocaleString('ar')} موسم`;

  return {
    id: detail.id,
    kind: detail.mediaType,
    title: detail.title,
    description: detail.overview ?? '',
    posterUri: images.posterUri,
    backdropUri: images.backdropUri,
    metadata: [
      `${year}  •  ${detail.mediaType === 'movie' ? 'فيلم' : 'مسلسل'}`,
      duration,
    ].filter((value): value is string => Boolean(value)),
    scoreText: Number(detail.voteAverage ?? 0).toFixed(1),
    scoreLabel: `TMDB · ${Number(detail.voteCount ?? 0).toLocaleString('ar')} تقييم`,
  };
}
