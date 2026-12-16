import { describe, expect, it } from 'vitest';
import { createBookContentDetailModel, createMediaContentDetailModel } from './content-detail-model';
import type { DetailResult } from '../types/tmdb';

describe('unified content detail model', () => {
  it('maps Hardcover book data into the shared presentation contract', () => {
    const model = createBookContentDetailModel({
      title: 'كتاب تجريبي',
      description: 'وصف الكتاب',
      coverUrl: 'https://assets.hardcover.app/book.jpg',
      firstPublishYear: 2020,
      pageCount: 240,
      isbn: '1234567890',
      ratingsAverage: 4.2,
      ratingsCount: 125,
    }, 77);

    expect(model).toMatchObject({
      id: 77,
      kind: 'book',
      title: 'كتاب تجريبي',
      description: 'وصف الكتاب',
      posterUri: 'https://assets.hardcover.app/book.jpg',
      backdropUri: 'https://assets.hardcover.app/book.jpg',
      metadata: ['سنة النشر 2020', '240 صفحة', 'ISBN 1234567890'],
      scoreText: '4.2 / 5',
    });
    expect(model.scoreLabel).toContain((125).toLocaleString('ar'));
  });

  it('maps movie and TV data through the same contract without losing type labels', () => {
    const base = {
      id: 9,
      title: 'عنوان',
      overview: 'نبذة',
      posterPath: '/poster.jpg',
      backdropPath: '/backdrop.jpg',
      date: '2024-03-01',
      voteAverage: 8.25,
      voteCount: 310,
      popularity: 1,
      genreIds: [],
      originalLanguage: 'en',
      isAnime: false,
      genres: [],
      tagline: '',
      status: '',
      cast: [],
      crew: [],
      videos: [],
      similar: [],
      seasons: [],
      numberOfSeasons: 0,
      numberOfEpisodes: 0,
      reviews: [],
    } satisfies Omit<DetailResult, 'mediaType' | 'runtimeMinutes'>;

    const movie = createMediaContentDetailModel(
      { ...base, mediaType: 'movie', runtimeMinutes: 125 },
      { posterUri: 'poster-url', backdropUri: 'backdrop-url' },
    );
    const tv = createMediaContentDetailModel(
      { ...base, mediaType: 'tv', runtimeMinutes: null, numberOfSeasons: 3 },
      { posterUri: 'poster-url', backdropUri: 'backdrop-url' },
    );

    expect(movie.kind).toBe('movie');
    expect(movie.metadata).toEqual(['2024  •  فيلم', `${(2).toLocaleString('ar')} س ${(5).toLocaleString('ar')} د`]);
    expect(tv.kind).toBe('tv');
    expect(tv.metadata).toEqual(['2024  •  مسلسل', `${(3).toLocaleString('ar')} موسم`]);
    expect(movie.posterUri).toBe('poster-url');
    expect(movie.backdropUri).toBe('backdrop-url');
  });
});
