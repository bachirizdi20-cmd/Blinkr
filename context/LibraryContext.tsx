import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ReviewMediaType } from '../types/tmdb';
import { getAccountLibraryStorageKeys, loadAccountLibraryStorage } from '../lib/library-storage';

export interface MediaRef {
  mediaType: ReviewMediaType;
  mediaId: number;
  title: string;
  posterPath: string | null;
  date?: string;
  genreIds?: number[];
  voteAverage?: number;
}

export const mediaKey = (mediaType: ReviewMediaType, mediaId: number) => `${mediaType}-${mediaId}`;

export interface DiaryEntry extends MediaRef {
  id: string;
  watchedDate: string; // YYYY-MM-DD
  rating?: number; // 0.5 - 5
  review?: string;
  rewatch: boolean;
  spoiler: boolean;
  createdAt: number;
}

export interface UserList {
  id: string;
  name: string;
  description: string;
  items: MediaRef[];
  createdAt: number;
  visibility?: 'public' | 'private';
}

export interface UserProfile {
  username: string;
  displayName?: string;
  favorites?: (MediaRef | null)[];
  bio: string;
  avatarColor: string;
  avatarUri?: string | null;
  isPrivate?: boolean;
  joinedAt: number;
}

interface WatchlistMap { [key: string]: MediaRef & { addedAt: number } }
interface LikesMap { [key: string]: MediaRef & { likedAt: number } }
interface EpisodeWatchedMap { [key: string]: boolean }

const AVATAR_COLORS = ['#33D6A6', '#FF9F43', '#4EA8DE', '#FF5C7A', '#B48CFF', '#FFC94D'];

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

interface LibraryContextValue {
  loaded: boolean;
  loadError: boolean;
  retryLoad: () => void;
  watchlist: WatchlistMap;
  likes: LikesMap;
  diary: DiaryEntry[];
  lists: UserList[];
  profile: UserProfile;
  episodeWatched: EpisodeWatchedMap;

  isInWatchlist: (mediaType: ReviewMediaType, mediaId: number) => boolean;
  toggleWatchlist: (item: MediaRef) => void;

  isLiked: (mediaType: ReviewMediaType, mediaId: number) => boolean;
  toggleLike: (item: MediaRef) => void;

  getDiaryForMedia: (mediaType: ReviewMediaType, mediaId: number) => DiaryEntry[];
  getLatestRating: (mediaType: ReviewMediaType, mediaId: number) => number | undefined;
  isWatched: (mediaType: ReviewMediaType, mediaId: number) => boolean;
  setQuickRating: (item: MediaRef, rating: number) => void;
  toggleWatchedQuick: (item: MediaRef) => void;
  addDiaryEntry: (entry: Omit<DiaryEntry, 'id' | 'createdAt'>) => string;
  updateDiaryEntry: (id: string, patch: Partial<DiaryEntry>) => void;
  deleteDiaryEntry: (id: string) => void;

  createList: (name: string, description: string, visibility?: 'public' | 'private') => string;
  deleteList: (id: string) => void;
  renameList: (id: string, name: string, description: string) => void;
  setListVisibility: (id: string, visibility: 'public' | 'private') => void;
  toggleItemInList: (listId: string, item: MediaRef) => void;
  isItemInList: (listId: string, mediaType: ReviewMediaType, mediaId: number) => boolean;

  updateProfile: (patch: Partial<UserProfile>) => void;

  toggleEpisodeWatched: (tvId: number, season: number, episode: number) => void;
  isEpisodeWatched: (tvId: number, season: number, episode: number) => boolean;
  markSeasonWatched: (tvId: number, season: number, episodeNumbers: number[], watched: boolean) => void;

  stats: {
    filmsWatched: number;
    showsWatched: number;
    totalLogged: number;
    avgRating: number;
    thisYear: number;
    genreTally: Record<number, number>;
  };
}

const LibraryContext = createContext<LibraryContextValue | undefined>(undefined);

export function LibraryProvider({ children, accountId }: { children: React.ReactNode; accountId: string }) {
  const storageKeys = useMemo(() => getAccountLibraryStorageKeys(accountId), [accountId]);
  const [loadedAccountId, setLoadedAccountId] = useState<string | null>(null);
  const [failedAccountId, setFailedAccountId] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const loaded = loadedAccountId === accountId;
  const loadError = failedAccountId === accountId;
  const retryLoad = useCallback(() => {
    setFailedAccountId(null);
    setLoadAttempt((attempt) => attempt + 1);
  }, []);
  const [watchlist, setWatchlist] = useState<WatchlistMap>({});
  const [likes, setLikes] = useState<LikesMap>({});
  const [diary, setDiary] = useState<DiaryEntry[]>([]);
  const [lists, setLists] = useState<UserList[]>([]);
  const [episodeWatched, setEpisodeWatched] = useState<EpisodeWatchedMap>({});
  const [profile, setProfile] = useState<UserProfile>({
    username: 'cinephile',
    displayName: '',
    favorites: [],
    bio: 'Tracking everything I watch.',
    avatarColor: AVATAR_COLORS[0],
    avatarUri: null,
    isPrivate: false,
    joinedAt: Date.now(),
  });

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { values } = await loadAccountLibraryStorage(AsyncStorage, accountId);
        if (!active) return;
        if (values.watchlist) setWatchlist(JSON.parse(values.watchlist));
        if (values.diary) setDiary(JSON.parse(values.diary));
        if (values.lists) setLists(JSON.parse(values.lists));
        if (values.likes) setLikes(JSON.parse(values.likes));
        if (values.profile) setProfile({ ...JSON.parse(values.profile), isPrivate: false });
        if (values.episodes) setEpisodeWatched(JSON.parse(values.episodes));
        setLoadedAccountId(accountId);
      } catch (err) {
        // Do not enable persistence after a failed read/migration; that could overwrite the old data.
        console.warn('Failed to load account library', err);
        if (active) setFailedAccountId(accountId);
      }
    })();
    return () => { active = false; };
  }, [accountId, loadAttempt]);

  useEffect(() => { if (loaded) AsyncStorage.setItem(storageKeys.watchlist, JSON.stringify(watchlist)); }, [watchlist, loaded, storageKeys.watchlist]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(storageKeys.diary, JSON.stringify(diary)); }, [diary, loaded, storageKeys.diary]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(storageKeys.lists, JSON.stringify(lists)); }, [lists, loaded, storageKeys.lists]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(storageKeys.likes, JSON.stringify(likes)); }, [likes, loaded, storageKeys.likes]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(storageKeys.profile, JSON.stringify(profile)); }, [profile, loaded, storageKeys.profile]);
  useEffect(() => { if (loaded) AsyncStorage.setItem(storageKeys.episodes, JSON.stringify(episodeWatched)); }, [episodeWatched, loaded, storageKeys.episodes]);

  const isInWatchlist = useCallback((mediaType: ReviewMediaType, mediaId: number) => !!watchlist[mediaKey(mediaType, mediaId)], [watchlist]);

  const toggleWatchlist = useCallback((item: MediaRef) => {
    const key = mediaKey(item.mediaType, item.mediaId);
    setWatchlist((prev) => {
      const next = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = { ...item, addedAt: Date.now() };
      return next;
    });
  }, []);

  const isLiked = useCallback((mediaType: ReviewMediaType, mediaId: number) => !!likes[mediaKey(mediaType, mediaId)], [likes]);

  const toggleLike = useCallback((item: MediaRef) => {
    const key = mediaKey(item.mediaType, item.mediaId);
    setLikes((prev) => {
      const next = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = { ...item, likedAt: Date.now() };
      return next;
    });
  }, []);

  const getDiaryForMedia = useCallback(
    (mediaType: ReviewMediaType, mediaId: number) =>
      diary
        .filter((e) => e.mediaType === mediaType && e.mediaId === mediaId)
        .sort((a, b) => b.createdAt - a.createdAt),
    [diary]
  );

  const getLatestRating = useCallback(
    (mediaType: ReviewMediaType, mediaId: number) => {
      const entries = diary
        .filter((e) => e.mediaType === mediaType && e.mediaId === mediaId && e.rating)
        .sort((a, b) => b.createdAt - a.createdAt);
      return entries[0]?.rating;
    },
    [diary]
  );

  const isWatched = useCallback(
    (mediaType: ReviewMediaType, mediaId: number) => diary.some((e) => e.mediaType === mediaType && e.mediaId === mediaId),
    [diary]
  );

  const addDiaryEntry = useCallback((entry: Omit<DiaryEntry, 'id' | 'createdAt'>) => {
    const id = uid();
    setDiary((prev) => [{ ...entry, id, createdAt: Date.now() }, ...prev]);
    return id;
  }, []);

  const updateDiaryEntry = useCallback((id: string, patch: Partial<DiaryEntry>) => {
    setDiary((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);

  const deleteDiaryEntry = useCallback((id: string) => {
    setDiary((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const setQuickRating = useCallback((item: MediaRef, rating: number) => {
    setDiary((prev) => {
      const existingIdx = prev.findIndex((e) => e.mediaType === item.mediaType && e.mediaId === item.mediaId);
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = { ...next[existingIdx], rating };
        return next;
      }
      const today = new Date().toISOString().slice(0, 10);
      return [
        {
          ...item,
          id: uid(),
          watchedDate: today,
          rating,
          rewatch: false,
          spoiler: false,
          createdAt: Date.now(),
        },
        ...prev,
      ];
    });
  }, []);

  const toggleWatchedQuick = useCallback((item: MediaRef) => {
    setDiary((prev) => {
      const has = prev.some((e) => e.mediaType === item.mediaType && e.mediaId === item.mediaId);
      if (has) return prev.filter((e) => !(e.mediaType === item.mediaType && e.mediaId === item.mediaId));
      const today = new Date().toISOString().slice(0, 10);
      return [
        { ...item, id: uid(), watchedDate: today, rewatch: false, spoiler: false, createdAt: Date.now() },
        ...prev,
      ];
    });
  }, []);

  const createList = useCallback((name: string, description: string, visibility: 'public' | 'private' = 'public') => {
    const id = uid();
    setLists((prev) => [{ id, name, description, visibility, items: [], createdAt: Date.now() }, ...prev]);
    return id;
  }, []);

  const deleteList = useCallback((id: string) => {
    setLists((prev) => prev.filter((l) => l.id !== id));
  }, []);

  const renameList = useCallback((id: string, name: string, description: string) => {
    setLists((prev) => prev.map((l) => (l.id === id ? { ...l, name, description } : l)));
  }, []);

  const setListVisibility = useCallback((id: string, visibility: 'public' | 'private') => {
    setLists((prev) => prev.map((l) => (l.id === id ? { ...l, visibility } : l)));
  }, []);

  const toggleItemInList = useCallback((listId: string, item: MediaRef) => {
    setLists((prev) =>
      prev.map((l) => {
        if (l.id !== listId) return l;
        const exists = l.items.some((i) => i.mediaType === item.mediaType && i.mediaId === item.mediaId);
        return {
          ...l,
          items: exists
            ? l.items.filter((i) => !(i.mediaType === item.mediaType && i.mediaId === item.mediaId))
            : [...l.items, item],
        };
      })
    );
  }, []);

  const isItemInList = useCallback(
    (listId: string, mediaType: ReviewMediaType, mediaId: number) => {
      const list = lists.find((l) => l.id === listId);
      return !!list?.items.some((i) => i.mediaType === mediaType && i.mediaId === mediaId);
    },
    [lists]
  );

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch, isPrivate: false }));
  }, []);

  const toggleEpisodeWatched = useCallback((tvId: number, season: number, episode: number) => {
    const key = `${tvId}-s${season}e${episode}`;
    setEpisodeWatched((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const isEpisodeWatched = useCallback(
    (tvId: number, season: number, episode: number) => !!episodeWatched[`${tvId}-s${season}e${episode}`],
    [episodeWatched]
  );

  const markSeasonWatched = useCallback((tvId: number, season: number, episodeNumbers: number[], watched: boolean) => {
    setEpisodeWatched((prev) => {
      const next = { ...prev };
      episodeNumbers.forEach((ep) => {
        const key = `${tvId}-s${season}e${ep}`;
        if (watched) next[key] = true;
        else delete next[key];
      });
      return next;
    });
  }, []);

  const stats = useMemo(() => {
    const filmsWatched = new Set(diary.filter((e) => e.mediaType === 'movie').map((e) => e.mediaId)).size;
    const showsWatched = new Set(diary.filter((e) => e.mediaType === 'tv').map((e) => e.mediaId)).size;
    const rated = diary.filter((e) => typeof e.rating === 'number');
    const avgRating = rated.length ? rated.reduce((s, e) => s + (e.rating ?? 0), 0) / rated.length : 0;
    const thisYearNum = new Date().getFullYear();
    const thisYear = diary.filter((e) => e.watchedDate?.slice(0, 4) === String(thisYearNum)).length;
    const genreTally: Record<number, number> = {};
    diary.forEach((e) => (e.genreIds ?? []).forEach((g) => (genreTally[g] = (genreTally[g] ?? 0) + 1)));
    return { filmsWatched, showsWatched, totalLogged: diary.length, avgRating, thisYear, genreTally };
  }, [diary]);

  const value: LibraryContextValue = {
    loaded,
    loadError,
    retryLoad,
    watchlist,
    likes,
    diary,
    lists,
    profile,
    episodeWatched,
    isInWatchlist,
    toggleWatchlist,
    isLiked,
    toggleLike,
    getDiaryForMedia,
    getLatestRating,
    isWatched,
    setQuickRating,
    toggleWatchedQuick,
    addDiaryEntry,
    updateDiaryEntry,
    deleteDiaryEntry,
    createList,
    deleteList,
    renameList,
    setListVisibility,
    toggleItemInList,
    isItemInList,
    updateProfile,
    toggleEpisodeWatched,
    isEpisodeWatched,
    markSeasonWatched,
    stats,
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}

export { AVATAR_COLORS };
