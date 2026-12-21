import { randomUUID } from "node:crypto";
import { and, avg, count, eq, desc, isNull, gt, or, not, inArray, like, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertMediaStatus, InsertReview, InsertUser, InsertUserData, MediaStatus, Review, authTokens, avatarBlobs, blocks, follows, followRequests, notifications, reports, reviewComments, reviewLikes, mediaStatuses, reviews, UserData, userData, users, conversations, chatMessages, InsertChatMessage, historicalPeopleFavorites, historicalOpinions, historicalPeopleViews } from "../drizzle/schema";
import { ENV } from "./_core/env";
import { randomBytes, createHash } from "node:crypto";
import { storageDelete, storageKeyFromUrl } from "./storage";

let _db: ReturnType<typeof drizzle> | null = null;

export function resolveDatabaseUrl(
  connectionString: string,
  hostOverride = ENV.databaseHostOverride,
  portOverride = ENV.databasePortOverride,
) {
  const host = hostOverride.trim();
  const port = portOverride.trim();
  if (!host && !port) return connectionString;

  const connectionUrl = new URL(connectionString);
  if (host) {
    if (!/^[A-Za-z0-9.-]+$/.test(host)) throw new Error("DATABASE_HOST_OVERRIDE must be a host name");
    connectionUrl.hostname = host;
  }
  if (port) {
    const numericPort = Number(port);
    if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) {
      throw new Error("DATABASE_PORT_OVERRIDE must be a valid TCP port");
    }
    connectionUrl.port = String(numericPort);
  }
  return connectionUrl.toString();
}

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && ENV.databaseUrl) {
    try {
      _db = drizzle(resolveDatabaseUrl(ENV.databaseUrl));
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function saveAvatarBlob(input: { key: string; userId: number; data: Buffer; contentType: "image/jpeg" }) {
  if (input.data.byteLength > 150 * 1024) throw new Error("Avatar exceeds the database storage limit");
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(avatarBlobs).values(input);
}

export async function readAvatarBlob(key: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.select({ contentType: avatarBlobs.contentType, data: avatarBlobs.data })
    .from(avatarBlobs).where(eq(avatarBlobs.key, key)).limit(1);
  const row = rows[0];
  return row ? { contentType: row.contentType, data: Buffer.from(row.data) } : null;
}

export async function deleteAvatarBlob(key: string, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(avatarBlobs).where(and(eq(avatarBlobs.key, key), eq(avatarBlobs.userId, userId)));
  return true;
}

export async function deleteAvatarBlobsByUser(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(avatarBlobs).where(eq(avatarBlobs.userId, userId));
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function createAuthToken(input: { userId: number; kind: "verify_email" | "reset_password"; ttlMs: number }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const raw = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(raw).digest("hex");
  await db.update(authTokens).set({ consumedAt: new Date() }).where(and(eq(authTokens.userId, input.userId), eq(authTokens.kind, input.kind), isNull(authTokens.consumedAt)));
  await db.insert(authTokens).values({ userId: input.userId, tokenHash, kind: input.kind, expiresAt: new Date(Date.now() + input.ttlMs) });
  return raw;
}

export async function consumeAuthToken(raw: string, kind: "verify_email" | "reset_password") {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const tokenHash = createHash("sha256").update(raw).digest("hex");
  const rows = await db.select().from(authTokens).where(and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.kind, kind), isNull(authTokens.consumedAt), gt(authTokens.expiresAt, new Date()))).limit(1);
  const token = rows[0];
  if (!token) return undefined;
  await db.update(authTokens).set({ consumedAt: new Date() }).where(eq(authTokens.id, token.id));
  return token;
}

export async function markEmailVerified(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
}

export async function updateUserPassword(userId: number, passwordHash: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
}

export async function updateUserDisplayName(userId: number, displayName: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set({ name: displayName }).where(eq(users.id, userId));
  return getUserById(userId);
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result[0];
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  try {
    const result = await db.select().from(users).where(eq(users.email, email)).limit(1);
    return result[0];
  } catch (error) {
    const errorChain: Array<Record<string, string | number | undefined>> = [];
    let current: unknown = error;
    for (let depth = 0; depth < 3 && current && typeof current === "object"; depth += 1) {
      const item = current as { name?: unknown; code?: unknown; errno?: unknown; sqlState?: unknown; cause?: unknown };
      errorChain.push({
        name: typeof item.name === "string" ? item.name : undefined,
        code: typeof item.code === "string" ? item.code : undefined,
        errno: typeof item.errno === "number" ? item.errno : undefined,
        sqlState: typeof item.sqlState === "string" ? item.sqlState : undefined,
      });
      current = item.cause;
    }
    console.error("[Database] User lookup failed", { errorChain });
    throw error;
  }
}

export async function createEmailUser(input: {
  email: string;
  passwordHash: string;
  name: string;
}) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const openId = `email_${randomUUID()}`;
  await db.insert(users).values({
    openId,
    email: input.email,
    passwordHash: input.passwordHash,
    name: input.name,
    loginMethod: "email",
    lastSignedIn: new Date(),
  });
  return getUserByOpenId(openId);
}

export async function syncFirebaseUser(input: { uid: string; email: string; name?: string | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const email = input.email.trim().toLowerCase();
  const displayName = input.name?.trim().slice(0, 80) || email.split("@")[0] || "Blinkr user";
  const now = new Date();
  const firebaseOpenId = `firebase_${createHash("sha256").update(input.uid).digest("hex").slice(0, 54)}`;
  const linkedUser = await getUserByOpenId(firebaseOpenId);

  if (linkedUser) {
    await db.update(users).set({
      email,
      name: displayName,
      loginMethod: "firebase",
      emailVerifiedAt: linkedUser.emailVerifiedAt ?? now,
      lastSignedIn: now,
    }).where(eq(users.id, linkedUser.id));
    return getUserById(linkedUser.id);
  }

  const existingUser = await getUserByEmail(email);
  if (existingUser) {
    await db.update(users).set({
      name: existingUser.name || displayName,
      loginMethod: "firebase",
      passwordHash: null,
      emailVerifiedAt: existingUser.emailVerifiedAt ?? now,
      lastSignedIn: now,
    }).where(eq(users.id, existingUser.id));
    return getUserById(existingUser.id);
  }

  await db.insert(users).values({
    openId: firebaseOpenId,
    email,
    name: displayName,
    loginMethod: "firebase",
    emailVerifiedAt: now,
    lastSignedIn: now,
  });
  return getUserByOpenId(firebaseOpenId);
}

async function isBlockedEitherWay(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, a: number, b: number) {
  const rows = await db.select({ id: blocks.id }).from(blocks).where(or(and(eq(blocks.userId, a), eq(blocks.blockedUserId, b)), and(eq(blocks.userId, b), eq(blocks.blockedUserId, a))));
  return rows.length > 0;
}

export async function searchUsers(viewerId: number, query: string) {
  const db = await getDb();
  if (!db) return [];
  const needle = query.trim();
  const escapedNeedle = needle.replace(/[\\%_]/g, "\\$&");
  const baseFilter = not(eq(users.id, viewerId));
  const searchFilter = needle
    ? and(baseFilter, or(like(users.name, `%${escapedNeedle}%`), like(userData.username, `%${escapedNeedle}%`)))
    : baseFilter;
  const rows = await db.select({ id: users.id, name: users.name, username: userData.username, bio: userData.bio, avatarUrl: userData.avatarUrl }).from(users).leftJoin(userData, eq(userData.userId, users.id)).where(searchFilter).orderBy(desc(users.lastSignedIn)).limit(50);
  const blockedRows = await db.select({ userId: blocks.userId, blockedUserId: blocks.blockedUserId }).from(blocks).where(or(eq(blocks.userId, viewerId), eq(blocks.blockedUserId, viewerId)));
  const blockedIds = new Set(blockedRows.map((row) => (row.userId === viewerId ? row.blockedUserId : row.userId)));
  return rows
    .filter((row) => !blockedIds.has(row.id))
    .map((row) => ({ ...row, isPrivate: false }));
}

export async function searchReviews(viewerId: number, query: string) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ review: reviews, username: userData.username, displayName: users.name, avatarUrl: userData.avatarUrl }).from(reviews).innerJoin(users, eq(users.id, reviews.userId)).leftJoin(userData, eq(userData.userId, reviews.userId)).orderBy(desc(reviews.updatedAt)).limit(100);
  const blockedRows = await db.select({ userId: blocks.userId, blockedUserId: blocks.blockedUserId }).from(blocks).where(or(eq(blocks.userId, viewerId), eq(blocks.blockedUserId, viewerId)));
  const blockedIds = new Set(blockedRows.map((row) => (row.userId === viewerId ? row.blockedUserId : row.userId)));
  const needle = query.trim().toLowerCase();
  const visibleRows = rows.filter((row) => !blockedIds.has(row.review.userId));
  if (!needle) return visibleRows.slice(0, 30);
  return visibleRows.filter((row) => `${row.review.title} ${row.review.review} ${row.username ?? ""} ${row.displayName ?? ""}`.toLowerCase().includes(needle)).slice(0, 50);
}

export async function toggleFollow(followerId: number, followingId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (followerId === followingId) throw new Error("Cannot follow yourself");
  if (await isBlockedEitherWay(db, followerId, followingId)) throw new Error("Unavailable");
  const existing = await db.select().from(follows).where(and(eq(follows.followerId, followerId), eq(follows.followingId, followingId))).limit(1);
  if (existing[0]) {
    await db.delete(follows).where(eq(follows.id, existing[0].id));
    return { following: false, requested: false } as const;
  }
  await db.insert(follows).values({ followerId, followingId });
  await db.insert(notifications).values({ userId: followingId, actorId: followerId, kind: "follow" });
  return { following: true, requested: false } as const;
}

export function redactPrivateProfile<
  T extends { isPrivate: boolean | null; bio: string | null },
>(
  profile: T,
  options: {
    isFollowing: boolean;
    isSelf: boolean;
    followerCount: number;
    followingCount: number;
    followsYou: boolean;
    followRequested?: boolean;
  },
) {
  return {
    ...profile,
    isPrivate: false,
    bio: profile.bio,
    followerCount: options.followerCount,
    followingCount: options.followingCount,
    isFollowing: options.isFollowing,
    isSelf: options.isSelf,
    followsYou: options.followsYou,
    followRequested: options.followRequested ?? false,
    locked: false,
  };
}

export async function getUserProfile(viewerId: number, targetUserId: number) {
  const db = await getDb();
  if (!db) return null;

  if (viewerId !== targetUserId && (await isBlockedEitherWay(db, viewerId, targetUserId))) {
    return null;
  }

  const rows = await db.select({ id: users.id, name: users.name, username: userData.username, bio: userData.bio, avatarUrl: userData.avatarUrl, isPrivate: userData.isPrivate, joinedAt: users.createdAt }).from(users).leftJoin(userData, eq(userData.userId, users.id)).where(eq(users.id, targetUserId)).limit(1);
  const profile = rows[0];
  if (!profile) return null;

  const [followerRows, followingRows, viewerFollowsRow, targetFollowsViewerRow, reviewStatsRows, reviewTypeRows] = await Promise.all([
    db.select({ id: follows.id }).from(follows).where(eq(follows.followingId, targetUserId)),
    db.select({ id: follows.id }).from(follows).where(eq(follows.followerId, targetUserId)),
    db.select().from(follows).where(and(eq(follows.followerId, viewerId), eq(follows.followingId, targetUserId))).limit(1),
    db.select().from(follows).where(and(eq(follows.followerId, targetUserId), eq(follows.followingId, viewerId))).limit(1),
    db.select({ total: count(), average: avg(reviews.rating) }).from(reviews).where(eq(reviews.userId, targetUserId)),
    db.select({ mediaType: reviews.mediaType, total: count() }).from(reviews).where(eq(reviews.userId, targetUserId)).groupBy(reviews.mediaType),
  ]);

  const isFollowing = viewerFollowsRow.length > 0;
  const isSelf = viewerId === targetUserId;
  const mediaReviewCount = (mediaType: string) => Number(reviewTypeRows.find((row) => row.mediaType === mediaType)?.total ?? 0);
  const reviewSummary = reviewStatsRows[0];
  return {
    ...redactPrivateProfile(profile, {
      isFollowing,
      isSelf,
      followerCount: followerRows.length,
      followingCount: followingRows.length,
      followsYou: targetFollowsViewerRow.length > 0,
      followRequested: false,
    }),
    joinedAt: profile.joinedAt,
    reviewCount: Number(reviewSummary?.total ?? 0),
    averageRating: reviewSummary?.average == null ? null : Math.round(Number(reviewSummary.average) * 10) / 10,
    movieReviewCount: mediaReviewCount("movie"),
    tvReviewCount: mediaReviewCount("tv"),
    bookReviewCount: mediaReviewCount("book"),
  };
}

export async function listPublicUserReviews(viewerId: number, targetUserId: number) {
  const db = await getDb();
  if (!db || (viewerId !== targetUserId && await isBlockedEitherWay(db, viewerId, targetUserId))) return [];

  const rows = await db.select({ review: reviews }).from(reviews)
    .where(eq(reviews.userId, targetUserId))
    .orderBy(desc(reviews.updatedAt))
    .limit(20);
  if (!rows.length) return [];

  const reviewIds = rows.map(({ review }) => review.id);
  const [likeRows, commentRows, myLikeRows] = await Promise.all([
    db.select({ reviewId: reviewLikes.reviewId }).from(reviewLikes).where(inArray(reviewLikes.reviewId, reviewIds)),
    db.select({ reviewId: reviewComments.reviewId }).from(reviewComments).where(inArray(reviewComments.reviewId, reviewIds)),
    db.select({ reviewId: reviewLikes.reviewId }).from(reviewLikes).where(and(inArray(reviewLikes.reviewId, reviewIds), eq(reviewLikes.userId, viewerId))),
  ]);
  const likeCounts = new Map<number, number>();
  const commentCounts = new Map<number, number>();
  for (const row of likeRows) likeCounts.set(row.reviewId, (likeCounts.get(row.reviewId) ?? 0) + 1);
  for (const row of commentRows) commentCounts.set(row.reviewId, (commentCounts.get(row.reviewId) ?? 0) + 1);
  const likedByMe = new Set(myLikeRows.map((row) => row.reviewId));

  return rows.map(({ review }) => ({
    review,
    likeCount: likeCounts.get(review.id) ?? 0,
    commentCount: commentCounts.get(review.id) ?? 0,
    likedByMe: likedByMe.has(review.id),
  }));
}

export async function listPublicUserTopReviews(viewerId: number, targetUserId: number) {
  const db = await getDb();
  if (!db || (viewerId !== targetUserId && await isBlockedEitherWay(db, viewerId, targetUserId))) return [];

  return db.select({
    id: reviews.id,
    mediaType: reviews.mediaType,
    mediaId: reviews.mediaId,
    title: reviews.title,
    posterPath: reviews.posterPath,
    rating: reviews.rating,
  }).from(reviews)
    .where(eq(reviews.userId, targetUserId))
    .orderBy(desc(reviews.rating), desc(reviews.updatedAt))
    .limit(5);
}

export async function listPublicUserMediaStatuses(viewerId: number, targetUserId: number) {
  const db = await getDb();
  if (!db || (viewerId !== targetUserId && await isBlockedEitherWay(db, viewerId, targetUserId))) return [];

  return db.select({
    mediaType: mediaStatuses.mediaType,
    mediaId: mediaStatuses.mediaId,
    title: mediaStatuses.title,
    posterPath: mediaStatuses.posterPath,
    status: mediaStatuses.status,
    updatedAt: mediaStatuses.updatedAt,
  }).from(mediaStatuses)
    .where(eq(mediaStatuses.userId, targetUserId))
    .orderBy(desc(mediaStatuses.updatedAt))
    .limit(50);
}

function publicMediaItems(value: unknown, limit: number) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => {
    if (!item || typeof item !== "object") return false;
    const media = item as Record<string, unknown>;
    return (media.mediaType === "movie" || media.mediaType === "tv" || media.mediaType === "book" || media.mediaType === "comic")
      && Number.isSafeInteger(Number(media.mediaId))
      && Number(media.mediaId) > 0
      && typeof media.title === "string";
  }).slice(0, limit).map((item) => ({
    mediaType: item.mediaType as "movie" | "tv" | "book" | "comic",
    mediaId: Number(item.mediaId),
    title: String(item.title).slice(0, 255),
    posterPath: typeof item.posterPath === "string" ? item.posterPath.slice(0, 255) : null,
    date: typeof item.date === "string" ? item.date.slice(0, 32) : null,
    rating: Number.isFinite(Number(item.rating)) ? Number(item.rating) : null,
    review: typeof item.review === "string" ? item.review.slice(0, 2000) : "",
    watchedDate: typeof item.watchedDate === "string" ? item.watchedDate.slice(0, 32) : null,
    createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : null,
    likedAt: Number.isFinite(Number(item.likedAt)) ? Number(item.likedAt) : null,
    addedAt: Number.isFinite(Number(item.addedAt)) ? Number(item.addedAt) : null,
  }));
}

export async function getPublicUserLibrary(viewerId: number, targetUserId: number) {
  const db = await getDb();
  if (!db || (viewerId !== targetUserId && await isBlockedEitherWay(db, viewerId, targetUserId))) return null;
  const rows = await db.select({ libraryJson: userData.libraryJson }).from(userData).where(eq(userData.userId, targetUserId)).limit(1);
  let library: Record<string, unknown> = {};
  try {
    const parsed: unknown = rows[0]?.libraryJson ? JSON.parse(rows[0].libraryJson) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) library = parsed as Record<string, unknown>;
  } catch {
    library = {};
  }

  const byTimestamp = (values: unknown[], field: "likedAt" | "addedAt" | "createdAt") => [...values].sort((left, right) => {
    const leftValue = left && typeof left === "object" ? Number((left as Record<string, unknown>)[field]) : 0;
    const rightValue = right && typeof right === "object" ? Number((right as Record<string, unknown>)[field]) : 0;
    return (Number.isFinite(rightValue) ? rightValue : 0) - (Number.isFinite(leftValue) ? leftValue : 0);
  });
  const likesValue = library.likes && typeof library.likes === "object" ? Object.values(library.likes as Record<string, unknown>) : [];
  const watchlistValue = library.watchlist && typeof library.watchlist === "object" ? Object.values(library.watchlist as Record<string, unknown>) : [];
  const diary = publicMediaItems(byTimestamp(Array.isArray(library.diary) ? library.diary : [], "createdAt"), 50);
  const lists = Array.isArray(library.lists) ? library.lists.slice(0, 20).flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const list = value as Record<string, unknown>;
    if (typeof list.name !== "string") return [];
    return [{
      id: typeof list.id === "string" ? list.id.slice(0, 100) : "",
      name: list.name.slice(0, 100),
      description: typeof list.description === "string" ? list.description.slice(0, 300) : "",
      items: publicMediaItems(byTimestamp(Array.isArray(list.items) ? list.items : [], "addedAt"), 30),
      createdAt: Number.isFinite(Number(list.createdAt)) ? Number(list.createdAt) : null,
    }];
  }) : [];

  const profileValue = library.profile && typeof library.profile === "object" ? library.profile as Record<string, unknown> : {};
  const favorites = publicMediaItems(Array.isArray(profileValue.favorites) ? profileValue.favorites : [], 5)
    .filter((item) => item.mediaType === "book" || item.mediaType === "movie" || item.mediaType === "tv");

  return {
    likes: publicMediaItems(byTimestamp(likesValue, "likedAt"), 30),
    watchlist: publicMediaItems(byTimestamp(watchlistValue, "addedAt"), 50),
    diary,
    lists,
    profile: { favorites },
  };
}

export async function listFollowingIds(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ followingId: follows.followingId }).from(follows).where(eq(follows.followerId, userId));
  return rows.map((row) => row.followingId);
}

export async function listFollowerIds(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ followerId: follows.followerId }).from(follows).where(eq(follows.followingId, userId));
  return rows.map((row) => row.followerId);
}

export async function getUserSocialStats(userId: number) {
  const db = await getDb();
  if (!db) return { followerCount: 0, followingCount: 0 };
  const [followers, following] = await Promise.all([
    db.select({ id: follows.id }).from(follows).where(eq(follows.followingId, userId)),
    db.select({ id: follows.id }).from(follows).where(eq(follows.followerId, userId)),
  ]);
  return { followerCount: followers.length, followingCount: following.length };
}

export async function listSocialFeed(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const followingIds = await listFollowingIds(userId);
  if (!followingIds.length) return [];
  const blocked = await db.select({ userId: blocks.userId, blockedUserId: blocks.blockedUserId }).from(blocks).where(or(eq(blocks.userId, userId), eq(blocks.blockedUserId, userId)));
  const blockedIds = blocked.map((row) => row.userId === userId ? row.blockedUserId : row.userId);
  const allowedIds = followingIds.filter((id) => !blockedIds.includes(id));
  if (!allowedIds.length) return [];

  const [reviewRows, statusRows] = await Promise.all([
    db.select({ review: reviews, username: userData.username, displayName: users.name, avatarUrl: userData.avatarUrl })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.userId))
      .leftJoin(userData, eq(userData.userId, reviews.userId))
      .where(inArray(reviews.userId, allowedIds))
      .orderBy(desc(reviews.updatedAt))
      .limit(50),
    db.select({
      status: mediaStatuses,
      username: userData.username,
      displayName: users.name,
      avatarUrl: userData.avatarUrl,
    })
      .from(mediaStatuses)
      .innerJoin(users, eq(users.id, mediaStatuses.userId))
      .leftJoin(userData, eq(userData.userId, mediaStatuses.userId))
      .where(and(
        inArray(mediaStatuses.userId, allowedIds),
        inArray(mediaStatuses.mediaType, ["movie", "tv", "book"]),
        inArray(mediaStatuses.status, ["watchlist", "watching", "watched"]),
      ))
      .orderBy(desc(mediaStatuses.updatedAt))
      .limit(50),
  ]);

  const reviewIds = reviewRows.map((row) => row.review.id);
  const [likeRows, commentRows, myLikeRows] = reviewIds.length ? await Promise.all([
    db.select({ reviewId: reviewLikes.reviewId }).from(reviewLikes).where(inArray(reviewLikes.reviewId, reviewIds)),
    db.select({ reviewId: reviewComments.reviewId }).from(reviewComments).where(inArray(reviewComments.reviewId, reviewIds)),
    db.select({ reviewId: reviewLikes.reviewId }).from(reviewLikes).where(and(inArray(reviewLikes.reviewId, reviewIds), eq(reviewLikes.userId, userId))),
  ]) : [[], [], []];

  const likeCounts = new Map<number, number>();
  for (const row of likeRows) likeCounts.set(row.reviewId, (likeCounts.get(row.reviewId) ?? 0) + 1);
  const commentCounts = new Map<number, number>();
  for (const row of commentRows) commentCounts.set(row.reviewId, (commentCounts.get(row.reviewId) ?? 0) + 1);
  const likedByMe = new Set(myLikeRows.map((row) => row.reviewId));

  const reviewEvents = reviewRows.map((row) => ({
    eventType: "review" as const,
    id: row.review.id,
    createdAt: row.review.updatedAt,
    ...row,
    likeCount: likeCounts.get(row.review.id) ?? 0,
    commentCount: commentCounts.get(row.review.id) ?? 0,
    likedByMe: likedByMe.has(row.review.id),
    listAddCount: statusRows.filter((statusRow) =>
      statusRow.status.status === "watchlist" &&
      statusRow.status.mediaType === row.review.mediaType &&
      statusRow.status.mediaId === row.review.mediaId &&
      (statusRow.status.mediaSource ?? null) === (row.review.mediaSource ?? null)
    ).length,
  }));

  const statusEvents = statusRows.map((row) => ({
    eventType: "status" as const,
    id: row.status.id,
    createdAt: row.status.updatedAt,
    userId: row.status.userId,
    username: row.username,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    status: row.status.status,
    mediaType: row.status.mediaType,
    mediaId: row.status.mediaId,
    mediaSource: row.status.mediaSource,
    title: row.status.title,
    posterPath: row.status.posterPath,
  }));

  return [...reviewEvents, ...statusEvents]
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, 50);
}

export async function toggleReviewLike(userId: number, reviewId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const review = (await db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1))[0];
  if (!review) throw new Error("Review not found");
  if (!(await canViewReview(db, userId, review))) throw new Error("Review unavailable");
  const existing = await db.select().from(reviewLikes).where(and(eq(reviewLikes.reviewId, reviewId), eq(reviewLikes.userId, userId))).limit(1);
  if (existing[0]) {
    await db.delete(reviewLikes).where(eq(reviewLikes.id, existing[0].id));
    return { liked: false } as const;
  }
  await db.insert(reviewLikes).values({ reviewId, userId });
  if (review.userId !== userId) await db.insert(notifications).values({ userId: review.userId, actorId: userId, kind: "like", reviewId });
  return { liked: true } as const;
}

export async function addReviewComment(userId: number, reviewId: number, text: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const review = (await db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1))[0];
  if (!review) throw new Error("Review not found");
  if (!(await canViewReview(db, userId, review))) throw new Error("Review unavailable");
  await db.insert(reviewComments).values({ reviewId, userId, text });
  if (review.userId !== userId) await db.insert(notifications).values({ userId: review.userId, actorId: userId, kind: "comment", reviewId });
  return { success: true } as const;
}

export async function listReviewComments(viewerId: number, reviewId: number) {
  const db = await getDb();
  if (!db) return [];
  const review = (await db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1))[0];
  if (!review || !(await canViewReview(db, viewerId, review))) return [];
  return db.select({ comment: reviewComments, name: users.name, username: userData.username }).from(reviewComments).innerJoin(users, eq(users.id, reviewComments.userId)).leftJoin(userData, eq(userData.userId, reviewComments.userId)).where(eq(reviewComments.reviewId, reviewId)).orderBy(desc(reviewComments.createdAt)).limit(100);
}

export async function listNotifications(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: notifications.id,
    userId: notifications.userId,
    actorId: notifications.actorId,
    kind: notifications.kind,
    reviewId: notifications.reviewId,
    reviewMediaType: reviews.mediaType,
    reviewMediaId: reviews.mediaId,
    conversationId: notifications.conversationId,
    readAt: notifications.readAt,
    createdAt: notifications.createdAt,
    actorName: users.name,
    actorUsername: userData.username,
    actorAvatarUrl: userData.avatarUrl,
    reviewTitle: reviews.title,
    reviewPosterPath: reviews.posterPath,
    reviewRating: reviews.rating,
  }).from(notifications)
    .leftJoin(users, eq(users.id, notifications.actorId))
    .leftJoin(userData, eq(userData.userId, notifications.actorId))
    .leftJoin(reviews, eq(reviews.id, notifications.reviewId))
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(100);
}

export async function markNotificationRead(userId: number, notificationId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, userId), eq(notifications.id, notificationId), isNull(notifications.readAt)));
}

export async function markNotificationsRead(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}

export async function addBlock(userId: number, blockedUserId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (userId === blockedUserId) throw new Error("Cannot block yourself");
  await db.insert(blocks).values({ userId, blockedUserId }).onDuplicateKeyUpdate({ set: { blockedUserId } });
  await db.delete(follows).where(or(and(eq(follows.followerId, userId), eq(follows.followingId, blockedUserId)), and(eq(follows.followerId, blockedUserId), eq(follows.followingId, userId))));
  return { success: true } as const;
}

export async function removeBlock(userId: number, blockedUserId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(blocks).where(and(eq(blocks.userId, userId), eq(blocks.blockedUserId, blockedUserId)));
  return { success: true } as const;
}

export async function listFollowRequests(userId: number) {
  void userId;
  return [];
}

export async function respondToFollowRequest(userId: number, requesterId: number, accept: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const request = (await db.select().from(followRequests).where(and(eq(followRequests.requesterId, requesterId), eq(followRequests.targetId, userId), eq(followRequests.status, "pending"))).limit(1))[0];
  if (!request) throw new Error("Follow request not found");
  if (accept) {
    await db.insert(follows).values({ followerId: requesterId, followingId: userId }).onDuplicateKeyUpdate({ set: { followingId: userId } });
    await db.insert(notifications).values({ userId: requesterId, actorId: userId, kind: "follow" });
  }
  await db.update(followRequests).set({ status: accept ? "accepted" : "rejected" }).where(eq(followRequests.id, request.id));
  return { accepted: accept } as const;
}

export async function cancelFollowRequest(requesterId: number, targetId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(followRequests).where(and(eq(followRequests.requesterId, requesterId), eq(followRequests.targetId, targetId), eq(followRequests.status, "pending")));
  return { success: true } as const;
}

export async function createReport(input: { reporterId: number; targetType: string; targetId: number; reason: string; details?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (input.targetType === "user" && input.reporterId === input.targetId) throw new Error("Cannot report yourself");
  if (input.targetType === "user") {
    const existing = await db.select({ id: reports.id }).from(reports).where(and(
      eq(reports.reporterId, input.reporterId),
      eq(reports.targetType, input.targetType),
      eq(reports.targetId, input.targetId),
    )).limit(1);
    if (existing.length) return { success: true, duplicate: true } as const;
  }
  await db.insert(reports).values(input);
  return { success: true } as const;
}

async function canViewReview(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, viewerId: number, review: Review) {
  if (viewerId === review.userId) return true;
  return !(await isBlockedEitherWay(db, viewerId, review.userId));
}

export async function getUserData(userId: number): Promise<UserData | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(userData).where(eq(userData.userId, userId)).limit(1);
  return result[0] ? { ...result[0], isPrivate: false } : undefined;
}

export async function upsertUserData(userId: number, patch: Partial<Omit<InsertUserData, 'userId' | 'id'>>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await getUserData(userId);
  const publicPatch = { ...patch, isPrivate: false };
  if (existing) {
    await db.update(userData).set(publicPatch).where(eq(userData.userId, userId));
    return { ...existing, ...publicPatch };
  }
  const values: InsertUserData = {
    userId,
    username: patch.username ?? 'cinephile',
    bio: patch.bio ?? '',
    avatarUrl: patch.avatarUrl ?? null,
    isPrivate: false,
    libraryJson: patch.libraryJson ?? '{}',
    socialJson: patch.socialJson ?? '{}',
  };
  await db.insert(userData).values(values);
  return await getUserData(userId);
}

export async function getUserReview(userId: number, mediaType: string, mediaId: number, mediaSource?: string | null): Promise<Review | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const sourceCondition = mediaSource ? eq(reviews.mediaSource, mediaSource) : isNull(reviews.mediaSource);
  const result = await db.select().from(reviews).where(and(eq(reviews.userId, userId), eq(reviews.mediaType, mediaType), eq(reviews.mediaId, mediaId), sourceCondition)).limit(1);
  return result[0];
}

export async function listUserReviews(userId: number): Promise<Review[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(reviews).where(eq(reviews.userId, userId)).orderBy(desc(reviews.updatedAt));
}

export async function upsertReview(input: Omit<InsertReview, 'id' | 'createdAt' | 'updatedAt'>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await getUserReview(input.userId, input.mediaType, input.mediaId, input.mediaSource);
  if (existing) {
    await db.update(reviews).set({ title: input.title, posterPath: input.posterPath, rating: input.rating, review: input.review, spoiler: input.spoiler, watchedDate: input.watchedDate }).where(eq(reviews.id, existing.id));
    return getUserReview(input.userId, input.mediaType, input.mediaId, input.mediaSource);
  }
  await db.insert(reviews).values(input);
  return getUserReview(input.userId, input.mediaType, input.mediaId, input.mediaSource);
}

export async function deleteUserReview(userId: number, mediaType: string, mediaId: number, mediaSource?: string | null) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const sourceCondition = mediaSource ? eq(reviews.mediaSource, mediaSource) : isNull(reviews.mediaSource);
  await db.delete(reviews).where(and(eq(reviews.mediaType, mediaType), eq(reviews.mediaId, mediaId), eq(reviews.userId, userId), sourceCondition));
}

export async function listUserMediaStatuses(userId: number): Promise<MediaStatus[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(mediaStatuses).where(eq(mediaStatuses.userId, userId)).orderBy(desc(mediaStatuses.updatedAt));
}

export async function getUserMediaStatus(userId: number, mediaType: string, mediaId: number, mediaSource?: string | null): Promise<MediaStatus | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const sourceCondition = mediaSource ? eq(mediaStatuses.mediaSource, mediaSource) : isNull(mediaStatuses.mediaSource);
  const result = await db.select().from(mediaStatuses).where(and(eq(mediaStatuses.userId, userId), eq(mediaStatuses.mediaType, mediaType), eq(mediaStatuses.mediaId, mediaId), sourceCondition)).limit(1);
  return result[0];
}

export async function upsertMediaStatus(input: Omit<InsertMediaStatus, 'id' | 'createdAt' | 'updatedAt'>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await getUserMediaStatus(input.userId, input.mediaType, input.mediaId, input.mediaSource);
  if (existing) {
    await db.update(mediaStatuses).set({ title: input.title, posterPath: input.posterPath, status: input.status }).where(eq(mediaStatuses.id, existing.id));
    return getUserMediaStatus(input.userId, input.mediaType, input.mediaId, input.mediaSource);
  }
  await db.insert(mediaStatuses).values(input);
  return getUserMediaStatus(input.userId, input.mediaType, input.mediaId, input.mediaSource);
}

export async function deleteMediaStatus(userId: number, mediaType: string, mediaId: number, mediaSource?: string | null) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const sourceCondition = mediaSource ? eq(mediaStatuses.mediaSource, mediaSource) : isNull(mediaStatuses.mediaSource);
  await db.delete(mediaStatuses).where(and(eq(mediaStatuses.userId, userId), eq(mediaStatuses.mediaType, mediaType), eq(mediaStatuses.mediaId, mediaId), sourceCondition));
}

export async function deleteUserAccount(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  // Best-effort: remove the user's avatar from storage before wiping their data.
  const profile = await db.select({ avatarUrl: userData.avatarUrl }).from(userData).where(eq(userData.userId, userId)).limit(1);
  const avatarKey = storageKeyFromUrl(profile[0]?.avatarUrl ?? null);
  if (avatarKey) {
    try {
      await storageDelete(avatarKey);
    } catch (error) {
      console.error("[Account] Failed to delete avatar during account deletion:", error);
    }
  }
  try {
    await deleteAvatarBlobsByUser(userId);
  } catch (error) {
    console.error("[Account] Failed to delete stored avatar blobs:", error);
  }

  // Conversations this user is part of, so we can also drop their messages.
  const myConversations = await db.select({ id: conversations.id }).from(conversations).where(or(eq(conversations.participantAId, userId), eq(conversations.participantBId, userId)));
  const conversationIds = myConversations.map((row) => row.id);

  if (conversationIds.length) {
    const mediaRows = await db.select({ mediaKey: chatMessages.mediaKey }).from(chatMessages).where(inArray(chatMessages.conversationId, conversationIds));
    for (const row of mediaRows) {
      if (!row.mediaKey) continue;
      try {
        await storageDelete(row.mediaKey);
      } catch (error) {
        console.error("[Account] Failed to delete chat media during account deletion:", error);
      }
    }
    await db.delete(chatMessages).where(inArray(chatMessages.conversationId, conversationIds));
    await db.delete(conversations).where(inArray(conversations.id, conversationIds));
  }

  await db.delete(reviewLikes).where(eq(reviewLikes.userId, userId));
  await db.delete(reviewComments).where(eq(reviewComments.userId, userId));
  await db.delete(notifications).where(or(eq(notifications.userId, userId), eq(notifications.actorId, userId)));
  await db.delete(blocks).where(or(eq(blocks.userId, userId), eq(blocks.blockedUserId, userId)));
  await db.delete(reports).where(eq(reports.reporterId, userId));
  await db.delete(followRequests).where(or(eq(followRequests.requesterId, userId), eq(followRequests.targetId, userId)));
  await db.delete(follows).where(or(eq(follows.followerId, userId), eq(follows.followingId, userId)));
  await db.delete(authTokens).where(eq(authTokens.userId, userId));

  await db.delete(reviews).where(eq(reviews.userId, userId));
  await db.delete(mediaStatuses).where(eq(mediaStatuses.userId, userId));
  await db.delete(userData).where(eq(userData.userId, userId));
  await db.delete(users).where(eq(users.id, userId));
}


function orderedPair(a: number, b: number) {
  return a < b ? { participantAId: a, participantBId: b } : { participantAId: b, participantBId: a };
}

export async function getOrCreateConversation(userId: number, otherUserId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (userId === otherUserId) throw new Error("Cannot create a conversation with yourself");
  if (await isBlockedEitherWay(db, userId, otherUserId)) throw new Error("Unavailable");
  const pair = orderedPair(userId, otherUserId);
  const existing = await db.select().from(conversations).where(and(eq(conversations.participantAId, pair.participantAId), eq(conversations.participantBId, pair.participantBId))).limit(1);
  if (existing[0]) return existing[0];
  await db.insert(conversations).values(pair);
  const created = await db.select().from(conversations).where(and(eq(conversations.participantAId, pair.participantAId), eq(conversations.participantBId, pair.participantBId))).limit(1);
  return created[0];
}

export async function userCanAccessConversation(userId: number, conversationId: number) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db.select().from(conversations).where(and(eq(conversations.id, conversationId), or(eq(conversations.participantAId, userId), eq(conversations.participantBId, userId)))).limit(1);
  return Boolean(rows[0]);
}

export async function listChatMessages(userId: number, otherUserId: number) {
  const conversation = await getOrCreateConversation(userId, otherUserId);
  const db = await getDb();
  if (!db || !conversation) return [];
  await db.update(chatMessages).set({ readAt: new Date() }).where(and(eq(chatMessages.conversationId, conversation.id), not(eq(chatMessages.senderId, userId)), isNull(chatMessages.readAt)));
  return db.select().from(chatMessages).where(and(eq(chatMessages.conversationId, conversation.id), isNull(chatMessages.deletedAt))).orderBy(desc(chatMessages.createdAt)).limit(100);
}

export async function listConversations(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(conversations)
    .where(or(eq(conversations.participantAId, userId), eq(conversations.participantBId, userId)))
    .orderBy(desc(conversations.updatedAt));
  const result = [];
  for (const conversation of rows) {
    const otherUserId = conversation.participantAId === userId ? conversation.participantBId : conversation.participantAId;
    if (await isBlockedEitherWay(db, userId, otherUserId)) continue;
    const [person, lastRows, unreadRows] = await Promise.all([
      db.select({ id: users.id, name: users.name, username: userData.username, bio: userData.bio, avatarUrl: userData.avatarUrl }).from(users).leftJoin(userData, eq(userData.userId, users.id)).where(eq(users.id, otherUserId)).limit(1),
      db.select().from(chatMessages).where(and(eq(chatMessages.conversationId, conversation.id), isNull(chatMessages.deletedAt))).orderBy(desc(chatMessages.createdAt)).limit(1),
      db.select({ id: chatMessages.id }).from(chatMessages).where(and(eq(chatMessages.conversationId, conversation.id), eq(chatMessages.senderId, otherUserId), isNull(chatMessages.readAt), isNull(chatMessages.deletedAt))),
    ]);
    if (!person[0]) continue;
    result.push({ conversationId: conversation.id, otherUserId, otherUser: person[0], lastMessage: lastRows[0] ?? null, unreadCount: unreadRows.length, updatedAt: conversation.updatedAt });
  }
  return result;
}

export async function createChatMessage(input: Omit<InsertChatMessage, "id" | "createdAt">, recipientId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const allowed = await userCanAccessConversation(input.senderId, input.conversationId);
  if (!allowed) throw new Error("Conversation access denied");
  await db.insert(chatMessages).values(input);
  await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, input.conversationId));
  const message = await db.select().from(chatMessages).where(and(eq(chatMessages.conversationId, input.conversationId), eq(chatMessages.senderId, input.senderId))).orderBy(desc(chatMessages.createdAt)).limit(1);
  await db.insert(notifications).values({ userId: recipientId, actorId: input.senderId, kind: "message", conversationId: input.conversationId });
  return message[0];
}

export async function deleteChatMessage(userId: number, messageId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(chatMessages).set({ deletedAt: new Date() }).where(and(eq(chatMessages.id, messageId), eq(chatMessages.senderId, userId)));
}

export async function deleteConversation(userId: number, otherUserId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const pair = orderedPair(userId, otherUserId);
  const conversation = (await db.select().from(conversations).where(and(eq(conversations.participantAId, pair.participantAId), eq(conversations.participantBId, pair.participantBId))).limit(1))[0];
  if (!conversation) return { success: true } as const;
  await db.delete(chatMessages).where(eq(chatMessages.conversationId, conversation.id));
  await db.delete(conversations).where(eq(conversations.id, conversation.id));
  return { success: true } as const;
}


export async function isHistoricalPersonFavorite(userId: number, personSlug: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db.select({ id: historicalPeopleFavorites.id }).from(historicalPeopleFavorites)
    .where(and(eq(historicalPeopleFavorites.userId, userId), eq(historicalPeopleFavorites.personSlug, personSlug))).limit(1);
  return rows.length > 0;
}

export async function toggleHistoricalPersonFavorite(input: { userId: number; personSlug: string; personName: string; imageUrl?: string | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await db.select({ id: historicalPeopleFavorites.id }).from(historicalPeopleFavorites)
    .where(and(eq(historicalPeopleFavorites.userId, input.userId), eq(historicalPeopleFavorites.personSlug, input.personSlug))).limit(1);
  if (existing[0]) {
    await db.delete(historicalPeopleFavorites).where(eq(historicalPeopleFavorites.id, existing[0].id));
    return { favorite: false } as const;
  }
  await db.insert(historicalPeopleFavorites).values({
    userId: input.userId, personSlug: input.personSlug, personName: input.personName, imageUrl: input.imageUrl ?? null,
  });
  return { favorite: true } as const;
}

export async function listHistoricalPersonFavorites(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(historicalPeopleFavorites)
    .where(eq(historicalPeopleFavorites.userId, userId)).orderBy(desc(historicalPeopleFavorites.createdAt)).limit(200);
}

export async function createHistoricalOpinion(input: { userId: number; personSlug: string; personName: string; text: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(historicalOpinions).values(input);
  return { success: true } as const;
}

export async function listHistoricalOpinions(personSlug: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select({
    id: historicalOpinions.id,
    userId: historicalOpinions.userId,
    personSlug: historicalOpinions.personSlug,
    personName: historicalOpinions.personName,
    text: historicalOpinions.text,
    createdAt: historicalOpinions.createdAt,
    username: userData.username,
    displayName: users.name,
    avatarUrl: userData.avatarUrl,
  }).from(historicalOpinions)
    .innerJoin(users, eq(users.id, historicalOpinions.userId))
    .leftJoin(userData, eq(userData.userId, historicalOpinions.userId))
    .where(eq(historicalOpinions.personSlug, personSlug))
    .orderBy(desc(historicalOpinions.createdAt)).limit(50);
}

export async function recordHistoricalPersonView(input: { userId: number; personSlug: string; personName: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const viewDate = new Date().toISOString().slice(0, 10);
  await db.insert(historicalPeopleViews).values({ userId: input.userId, personSlug: input.personSlug, personName: input.personName, viewDate })
    .onDuplicateKeyUpdate({ set: { personSlug: sql`personSlug` } });
  return { recorded: true } as const;
}

export async function listTrendingHistoricalPeople() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [favorites, opinions, views] = await Promise.all([
    db.select({ personSlug: historicalPeopleFavorites.personSlug, personName: historicalPeopleFavorites.personName, imageUrl: historicalPeopleFavorites.imageUrl })
      .from(historicalPeopleFavorites).where(gt(historicalPeopleFavorites.createdAt, since)).limit(5000),
    db.select({ personSlug: historicalOpinions.personSlug, personName: historicalOpinions.personName, total: count() })
      .from(historicalOpinions).where(gt(historicalOpinions.createdAt, since))
      .groupBy(historicalOpinions.personSlug, historicalOpinions.personName),
    db.select({ personSlug: historicalPeopleViews.personSlug, personName: historicalPeopleViews.personName, total: count() })
      .from(historicalPeopleViews).where(gt(historicalPeopleViews.createdAt, since))
      .groupBy(historicalPeopleViews.personSlug),
  ]);
  const scores = new Map<string, { personSlug: string; personName: string; imageUrl: string | null; score: number }>();
  for (const row of favorites) {
    const current = scores.get(row.personSlug) ?? { personSlug: row.personSlug, personName: row.personName, imageUrl: row.imageUrl, score: 0 };
    current.score += 1;
    if (!current.imageUrl && row.imageUrl) current.imageUrl = row.imageUrl;
    scores.set(row.personSlug, current);
  }
  for (const row of opinions) {
    const current = scores.get(row.personSlug) ?? { personSlug: row.personSlug, personName: row.personName, imageUrl: null, score: 0 };
    current.score += Number(row.total) * 2;
    scores.set(row.personSlug, current);
  }
  for (const row of views) {
    const current = scores.get(row.personSlug) ?? { personSlug: row.personSlug, personName: row.personName, imageUrl: null, score: 0 };
    current.score += Number(row.total);
    scores.set(row.personSlug, current);
  }
  return [...scores.values()].sort((a, b) => b.score - a.score).slice(0, 12);
}
