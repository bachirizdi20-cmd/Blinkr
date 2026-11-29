import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import * as db from "./db";
import { ENV } from "./_core/env";
import { sdk } from "./_core/sdk";
import { hashPassword, normalizeEmail, verifyPassword } from "./password";
import { storagePut, storageDelete, storageKeyFromUrl, isStorageConfigured, isStorageDeletionSupported } from "./storage";
import { AvatarImageInputError, normalizeAvatarDataUri } from "./avatar-image";
import { assertLoginAllowed, clearLoginFailures, LoginRateLimitError } from "./rate-limit";
import { createAuthToken, consumeAuthToken, markEmailVerified, updateUserPassword } from "./db";
import { getPublicApiBaseUrl, sendAuthEmail } from "./email";
import { verifyFirebaseIdToken } from "./_core/firebase-auth";
import { HardcoverError, getHardcoverAuthorBooks, getHardcoverBook, getHardcoverSimilarBooks, getHardcoverTrendingBooks, searchHardcoverBooks } from "./hardcover";
import { ComicVineError, getComicVineComic, getSimilarComicVine, getTrendingComicVine, searchComicVine } from "./comic-vine";

const tmdbPathSchema = z.string().regex(
  /^\/(?:trending|movie|tv|discover|genre|search|person|authentication)(?:\/[A-Za-z0-9_,-]+)*$/,
  "Unsupported TMDB resource",
);

const tmdbParamsSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));

function toPublicUser(user: { id: number; openId: string; name: string | null; email: string | null; loginMethod: string | null; lastSignedIn: Date; emailVerifiedAt?: Date | null }) {
  return { id: user.id, openId: user.openId, name: user.name, email: user.email, loginMethod: user.loginMethod, lastSignedIn: user.lastSignedIn, emailVerifiedAt: user.emailVerifiedAt ?? null };
}

async function fetchTmdbResource(path: string, params: Record<string, string | number | boolean>) {
  if (!ENV.tmdbApiReadToken) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "TMDB is not configured" });
  }

  const query = new URLSearchParams({
    language: "en-US",
    ...Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)])),
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`https://api.themoviedb.org/3${path}?${query}`, {
      headers: {
        Authorization: `Bearer ${ENV.tmdbApiReadToken}`,
        Accept: "application/json",
      },
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => null)) as { status_message?: string } | null;
    if (!response.ok) {
      const message = body?.status_message ?? `TMDB request failed (${response.status})`;
      throw new TRPCError({
        code: response.status === 404 ? "NOT_FOUND" : response.status === 429 ? "TOO_MANY_REQUESTS" : "BAD_GATEWAY",
        message,
      });
    }
    return body;
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new TRPCError({ code: "TIMEOUT", message: "TMDB request timed out" });
    }
    throw new TRPCError({ code: "BAD_GATEWAY", message: "TMDB is temporarily unavailable" });
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchRawgResource(path: string, params: Record<string, string | number> = {}) {
  if (!ENV.rawgApiKey) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "RAWG is not configured on the server" });
  const query = new URLSearchParams({ key: ENV.rawgApiKey, ...Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)])) });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch("https://api.rawg.io/api" + path + "?" + query, { headers: { Accept: "application/json" }, signal: controller.signal });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new TRPCError({ code: response.status === 404 ? "NOT_FOUND" : response.status === 429 ? "TOO_MANY_REQUESTS" : "BAD_GATEWAY", message: response.status === 401 || response.status === 403 ? "مفتاح RAWG غير صالح أو غير مفعّل." : "تعذر تحميل بيانات الألعاب من RAWG." });
    return body;
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    if (error instanceof Error && error.name === "AbortError") throw new TRPCError({ code: "TIMEOUT", message: "انتهت مهلة الاتصال بخدمة الألعاب." });
    throw new TRPCError({ code: "BAD_GATEWAY", message: "خدمة الألعاب غير متاحة مؤقتًا." });
  } finally { clearTimeout(timeout); }
}
async function fetchRawgGames(params: Record<string, string | number>) { return fetchRawgResource("/games", params); }

const BLOCKED_GAME_TERMS = /(?:hentai|porn(?:ographic)?|xxx|adult[- ]?only|sexual content|sex game|erotic|nudity|explicit sexual)/i;
const ALLOWED_PARENT_PLATFORMS = new Set(["pc", "playstation", "xbox", "nintendo"]);

function isAllowedVideoGame(game: any): boolean {
  const esrb = String(game?.esrb_rating?.slug ?? "").toLowerCase();
  if (esrb === "adults-only" || esrb === "adult" || esrb === "ao") return false;

  const platformGroups = Array.isArray(game?.parent_platforms)
    ? game.parent_platforms.map((item: any) => String(item?.platform?.slug ?? "").toLowerCase())
    : [];
  const platformSlugs = Array.isArray(game?.platforms)
    ? game.platforms.map((item: any) => String(item?.platform?.slug ?? "").toLowerCase())
    : [];
  const hasSupportedPlatform = [...platformGroups, ...platformSlugs].some((slug) =>
    ALLOWED_PARENT_PLATFORMS.has(slug) ||
    ["windows", "mac", "linux", "playstation", "xbox", "nintendo-switch", "wii", "wii-u"].includes(slug)
  );
  if (!hasSupportedPlatform) return false;

  const descriptors = [
    game?.name,
    ...(Array.isArray(game?.tags) ? game.tags.flatMap((item: any) => [item?.name, item?.slug]) : []),
    ...(Array.isArray(game?.genres) ? game.genres.flatMap((item: any) => [item?.name, item?.slug]) : []),
  ].filter(Boolean).join(" ");
  return !BLOCKED_GAME_TERMS.test(descriptors);
}

async function fetchFilteredRawgGames(params: Record<string, string | number>) {
  const response = await fetchRawgGames({ parent_platforms: "1,2,3,7", ...params }) as any;
  const results = Array.isArray(response?.results) ? response.results.filter(isAllowedVideoGame) : [];
  return { ...response, results, count: results.length };
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    register: publicProcedure
      .input(z.object({
        email: z.string().trim().email().max(320),
        password: z.string().min(8).max(128),
        name: z.string().trim().min(2).max(80),
      }))
      .mutation(async ({ ctx, input }) => {
        const email = normalizeEmail(input.email);
        const existing = await db.getUserByEmail(email);
        if (existing) {
          throw new TRPCError({ code: "CONFLICT", message: "An account with this email already exists" });
        }

        const user = await db.createEmailUser({
          email,
          name: input.name.trim(),
          passwordHash: await hashPassword(input.password),
        });
        if (!user) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Could not create account" });

        const verificationToken = await createAuthToken({ userId: user.id, kind: "verify_email", ttlMs: 24 * 60 * 60 * 1000 });
        try {
          await sendAuthEmail({
            to: email,
            subject: "Verify your Reelog email",
            title: "Verify your email",
            body: "Confirm your email address to secure your Reelog account.",
            actionUrl: `${getPublicApiBaseUrl()}/api/auth/verify?token=${encodeURIComponent(verificationToken)}`,
          });
        } catch (error) {
          console.error("[Auth] Verification email failed", error);
        }

        const sessionToken = await sdk.createSessionToken(user.openId, { name: user.name ?? email });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: 365 * 24 * 60 * 60 * 1000 });
        return { sessionToken, user: toPublicUser(user) };
      }),
    login: publicProcedure
      .input(z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(128) }))
      .mutation(async ({ ctx, input }) => {
        const email = normalizeEmail(input.email);
        try {
          await assertLoginAllowed(email);
        } catch (error) {
          if (error instanceof LoginRateLimitError) {
            throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many failed attempts. Please wait and try again." });
          }
          throw error;
        }
        const user = await db.getUserByEmail(email);
        const valid = Boolean(user?.passwordHash && await verifyPassword(input.password, user.passwordHash));
        if (!user || !valid) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Email or password is incorrect" });
        }
        await clearLoginFailures(email);

        await db.upsertUser({ openId: user.openId, lastSignedIn: new Date() });
        const sessionToken = await sdk.createSessionToken(user.openId, { name: user.name ?? email });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: 365 * 24 * 60 * 60 * 1000 });
        return { sessionToken, user: toPublicUser({ ...user, lastSignedIn: new Date() }) };
      }),
    firebaseSession: publicProcedure
      .input(z.object({ idToken: z.string().min(100).max(10_000), name: z.string().trim().min(1).max(80).optional() }))
      .mutation(async ({ ctx, input }) => {
        const identity = await verifyFirebaseIdToken(input.idToken);
        const user = await db.syncFirebaseUser({ uid: identity.uid, email: identity.email, name: input.name });
        if (!user) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Could not synchronize the Blinkr account" });

        const sessionToken = await sdk.createSessionToken(user.openId, { name: user.name ?? identity.email });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: 365 * 24 * 60 * 60 * 1000 });
        return { sessionToken, user: toPublicUser(user) };
      }),
    me: publicProcedure.query((opts) => opts.ctx.user),
    requestVerification: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user.email) throw new TRPCError({ code: "BAD_REQUEST", message: "An email address is required" });
      const token = await createAuthToken({ userId: ctx.user.id, kind: "verify_email", ttlMs: 24 * 60 * 60 * 1000 });
      await sendAuthEmail({ to: ctx.user.email, subject: "Verify your Reelog email", title: "Verify your email", body: "Confirm your email address to secure your Reelog account.", actionUrl: `${getPublicApiBaseUrl()}/api/auth/verify?token=${encodeURIComponent(token)}` });
      return { success: true } as const;
    }),
    verifyEmail: publicProcedure.input(z.object({ token: z.string().min(32).max(128) })).mutation(async ({ input }) => {
      const token = await consumeAuthToken(input.token, "verify_email");
      if (!token) throw new TRPCError({ code: "BAD_REQUEST", message: "This verification link is invalid or expired" });
      await markEmailVerified(token.userId);
      return { success: true } as const;
    }),
    forgotPassword: publicProcedure.input(z.object({ email: z.string().trim().email().max(320) })).mutation(async ({ ctx, input }) => {
      const user = await db.getUserByEmail(normalizeEmail(input.email));
      if (user?.email && user.passwordHash) {
        const token = await createAuthToken({ userId: user.id, kind: "reset_password", ttlMs: 30 * 60 * 1000 });
        try {
          await sendAuthEmail({ to: user.email, subject: "Reset your Reelog password", title: "Reset your password", body: "Use the secure link below to choose a new password. This link expires in 30 minutes.", actionUrl: `${getPublicApiBaseUrl()}/reset-password?token=${encodeURIComponent(token)}` });
        } catch (error) {
          console.error("[Auth] Reset email failed", error);
        }
      }
      return { success: true } as const;
    }),
    resetPassword: publicProcedure.input(z.object({ token: z.string().min(32).max(128), password: z.string().min(8).max(128) })).mutation(async ({ input }) => {
      const token = await consumeAuthToken(input.token, "reset_password");
      if (!token) throw new TRPCError({ code: "BAD_REQUEST", message: "This reset link is invalid or expired" });
      await updateUserPassword(token.userId, await hashPassword(input.password));
      return { success: true } as const;
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  account: router({
    me: protectedProcedure.query(async ({ ctx }) => ({ user: ctx.user, data: await db.getUserData(ctx.user.id), socialStats: await db.getUserSocialStats(ctx.user.id), storageConfigured: isStorageConfigured(), storageDeletionSupported: isStorageDeletionSupported() })),
    uploadAvatar: protectedProcedure
      .input(z.object({ dataUri: z.string().max(7_000_000) }))
      .mutation(async ({ ctx, input }) => {
        let data: Buffer;
        try {
          data = await normalizeAvatarDataUri(input.dataUri);
        } catch (error) {
          if (!(error instanceof AvatarImageInputError)) throw error;
          throw new TRPCError({
            code: error.reason === "too_large" ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
            message: error.reason === "too_large"
              ? "حجم الصورة أكبر من 5 ميغابايت. اختر صورة أصغر."
              : "الصورة غير صالحة. اختر صورة بصيغة JPEG أو PNG أو WebP.",
          });
        }

        const stored = await storagePut(`avatars/user-${ctx.user.id}`, data, "image/jpeg");
        return stored;
      }),
    discardAvatar: protectedProcedure
      .input(z.object({ key: z.string().min(1).max(255) }))
      .mutation(async ({ ctx, input }) => {
        const ownedKeyPattern = new RegExp(`^avatars/(?:db/)?user-${ctx.user.id}_[a-f0-9]{8}$`);
        if (!ownedKeyPattern.test(input.key)) throw new TRPCError({ code: "FORBIDDEN", message: "Invalid avatar key" });
        const currentKey = storageKeyFromUrl((await db.getUserData(ctx.user.id))?.avatarUrl ?? null);
        if (currentKey === input.key) throw new TRPCError({ code: "FORBIDDEN", message: "Cannot delete the active avatar" });
        const deleted = await storageDelete(input.key);
        return { success: true, physicallyDeleted: deleted } as const;
      }),
    updateProfile: protectedProcedure
      .input(z.object({ username: z.string().trim().min(2).max(64).optional(), bio: z.string().trim().max(160).optional(), avatarUrl: z.string().max(2_000_000).nullable().optional() }))
      .mutation(async ({ ctx, input }) => {
        const previous = input.avatarUrl === undefined ? null : await db.getUserData(ctx.user.id);
        const updated = await db.upsertUserData(ctx.user.id, input);
        const previousKey = storageKeyFromUrl(previous?.avatarUrl ?? null);
        const nextKey = storageKeyFromUrl(input.avatarUrl ?? null);
        const ownedKeyPattern = new RegExp(`^avatars/(?:db/)?user-${ctx.user.id}_[a-f0-9]{8}$`);
        if (previousKey && previousKey !== nextKey && ownedKeyPattern.test(previousKey)) {
          try {
            const deleted = await storageDelete(previousKey);
            if (!deleted) console.warn("[Avatar] Storage backend does not support physical deletion of previous images");
          } catch (error) {
            console.error("[Avatar] Failed to delete previous avatar:", error);
          }
        }
        return updated;
      }),
    sync: protectedProcedure
      .input(z.object({ libraryJson: z.string().max(2_000_000), socialJson: z.string().max(2_000_000) }))
      .mutation(async ({ ctx, input }) => db.upsertUserData(ctx.user.id, input)),
    delete: protectedProcedure
      .input(z.object({ confirmation: z.literal("DELETE MY ACCOUNT") }))
      .mutation(async ({ ctx }) => {
        await db.deleteUserAccount(ctx.user.id);
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
        return { success: true } as const;
      }),
  }),
  reviews: router({
    mine: protectedProcedure.query(({ ctx }) => db.listUserReviews(ctx.user.id)),
    getMine: protectedProcedure.input(z.object({ mediaType: z.enum(["movie", "tv", "book", "comic", "game"]), mediaId: z.number().int().positive(), mediaSource: z.literal("hardcover").optional() })).query(({ ctx, input }) => db.getUserReview(ctx.user.id, input.mediaType, input.mediaId, input.mediaSource)),
    save: protectedProcedure.input(z.object({
      mediaType: z.enum(["movie", "tv", "book", "comic", "game"]),
      mediaId: z.number().int().positive(),
      mediaSource: z.literal("hardcover").optional(),
      title: z.string().trim().min(1).max(255),
      posterPath: z.string().max(255).nullable().optional(),
      rating: z.number().min(0).max(10).multipleOf(0.5),
      review: z.string().trim().max(5000),
      spoiler: z.boolean().default(false),
      watchedDate: z.string().datetime().nullable().optional(),
    })).mutation(({ ctx, input }) => db.upsertReview({
      userId: ctx.user.id,
      mediaType: input.mediaType,
      mediaId: input.mediaId,
      mediaSource: input.mediaSource ?? null,
      title: input.title,
      posterPath: input.posterPath ?? null,
      rating: input.rating,
      review: input.review,
      spoiler: input.spoiler,
      watchedDate: input.watchedDate ? new Date(input.watchedDate) : null,
    })),
    delete: protectedProcedure.input(z.object({ mediaType: z.enum(["movie", "tv", "book", "comic", "game"]), mediaId: z.number().int().positive(), mediaSource: z.literal("hardcover").optional() })).mutation(async ({ ctx, input }) => {
      await db.deleteUserReview(ctx.user.id, input.mediaType, input.mediaId, input.mediaSource);
      return { success: true } as const;
    }),
  }),
  social: router({
    users: protectedProcedure.input(z.object({ query: z.string().trim().max(80).default("") })).query(({ ctx, input }) => db.searchUsers(ctx.user.id, input.query)),
    profile: protectedProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ ctx, input }) => db.getUserProfile(ctx.user.id, input.userId)),
    userReviews: protectedProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ ctx, input }) => db.listPublicUserReviews(ctx.user.id, input.userId)),
    userTopReviews: protectedProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ ctx, input }) => db.listPublicUserTopReviews(ctx.user.id, input.userId)),
    userMediaStatuses: protectedProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ ctx, input }) => db.listPublicUserMediaStatuses(ctx.user.id, input.userId)),
    userLibrary: protectedProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ ctx, input }) => db.getPublicUserLibrary(ctx.user.id, input.userId)),
    searchReviews: protectedProcedure.input(z.object({ query: z.string().trim().max(120).default("") })).query(({ ctx, input }) => db.searchReviews(ctx.user.id, input.query)),
    following: protectedProcedure.query(({ ctx }) => db.listFollowingIds(ctx.user.id)),
    followers: protectedProcedure.query(({ ctx }) => db.listFollowerIds(ctx.user.id)),
    followRequests: protectedProcedure.query(({ ctx }) => db.listFollowRequests(ctx.user.id)),
    respondToFollowRequest: protectedProcedure.input(z.object({ requesterId: z.number().int().positive(), accept: z.boolean() })).mutation(({ ctx, input }) => db.respondToFollowRequest(ctx.user.id, input.requesterId, input.accept)),
    cancelFollowRequest: protectedProcedure.input(z.object({ targetId: z.number().int().positive() })).mutation(({ ctx, input }) => db.cancelFollowRequest(ctx.user.id, input.targetId)),
    feed: protectedProcedure.query(({ ctx }) => db.listSocialFeed(ctx.user.id)),
    toggleFollow: protectedProcedure.input(z.object({ userId: z.number().int().positive() })).mutation(({ ctx, input }) => db.toggleFollow(ctx.user.id, input.userId)),
    notifications: protectedProcedure.query(({ ctx }) => db.listNotifications(ctx.user.id)),
    markNotificationRead: protectedProcedure.input(z.object({ notificationId: z.number().int().positive() })).mutation(async ({ ctx, input }) => { await db.markNotificationRead(ctx.user.id, input.notificationId); return { success: true } as const; }),
    markNotificationsRead: protectedProcedure.mutation(async ({ ctx }) => { await db.markNotificationsRead(ctx.user.id); return { success: true } as const; }),
    block: protectedProcedure.input(z.object({ userId: z.number().int().positive() })).mutation(({ ctx, input }) => db.addBlock(ctx.user.id, input.userId)),
    unblock: protectedProcedure.input(z.object({ userId: z.number().int().positive() })).mutation(({ ctx, input }) => db.removeBlock(ctx.user.id, input.userId)),
    report: protectedProcedure.input(z.object({ targetType: z.enum(["review", "comment", "user"]), targetId: z.number().int().positive(), reason: z.enum(["spam", "harassment", "spoiler", "other"]), details: z.string().trim().max(1000).optional() })).mutation(async ({ ctx, input }) => {
      if (input.targetType === "user") {
        if (input.targetId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot report your own account" });
        if (!(await db.getUserById(input.targetId))) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
      }
      return db.createReport({ reporterId: ctx.user.id, ...input });
    }),
    toggleLike: protectedProcedure.input(z.object({ reviewId: z.number().int().positive() })).mutation(({ ctx, input }) => db.toggleReviewLike(ctx.user.id, input.reviewId)),
    comments: protectedProcedure.input(z.object({ reviewId: z.number().int().positive() })).query(({ ctx, input }) => db.listReviewComments(ctx.user.id, input.reviewId)),
    addComment: protectedProcedure.input(z.object({ reviewId: z.number().int().positive(), text: z.string().trim().min(1).max(1000), parentCommentId: z.number().int().positive().optional() })).mutation(({ ctx, input }) => db.addReviewComment(ctx.user.id, input.reviewId, input.text, input.parentCommentId)),
    updateComment: protectedProcedure.input(z.object({ commentId: z.number().int().positive(), text: z.string().trim().min(1).max(1000) })).mutation(({ ctx, input }) => db.updateReviewComment(ctx.user.id, input.commentId, input.text)),
    deleteComment: protectedProcedure.input(z.object({ commentId: z.number().int().positive() })).mutation(({ ctx, input }) => db.deleteReviewComment(ctx.user.id, input.commentId)),
    conversation: protectedProcedure.input(z.object({ otherUserId: z.number().int().positive() })).query(({ ctx, input }) => db.getOrCreateConversation(ctx.user.id, input.otherUserId)),
    conversations: protectedProcedure.query(({ ctx }) => db.listConversations(ctx.user.id)),
    messages: protectedProcedure.input(z.object({ otherUserId: z.number().int().positive() })).query(({ ctx, input }) => db.listChatMessages(ctx.user.id, input.otherUserId)),
    sendMessage: protectedProcedure.input(z.object({ otherUserId: z.number().int().positive(), text: z.string().trim().min(1).max(4000), replyToId: z.number().int().positive().optional() })).mutation(async ({ ctx, input }) => {
      const conversation = await db.getOrCreateConversation(ctx.user.id, input.otherUserId);
      if (!conversation) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Conversation unavailable' });
      return db.createChatMessage({ conversationId: conversation.id, senderId: ctx.user.id, text: input.text, replyToId: input.replyToId ?? null }, input.otherUserId);
    }),
    updateMessage: protectedProcedure.input(z.object({ messageId: z.number().int().positive(), text: z.string().trim().min(1).max(4000) })).mutation(({ ctx, input }) => db.updateChatMessage(ctx.user.id, input.messageId, input.text)),
    deleteMessage: protectedProcedure.input(z.object({ messageId: z.number().int().positive() })).mutation(({ ctx, input }) => db.deleteChatMessage(ctx.user.id, input.messageId)),
    deleteConversation: protectedProcedure.input(z.object({ otherUserId: z.number().int().positive() })).mutation(({ ctx, input }) => db.deleteConversation(ctx.user.id, input.otherUserId)),
    shareMedia: protectedProcedure.input(z.object({ otherUserId: z.number().int().positive(), mediaType: z.enum(['movie', 'tv', 'book', 'comic', 'game']), mediaId: z.number().int().positive(), mediaSource: z.literal("hardcover").optional(), title: z.string().trim().min(1).max(255), posterPath: z.string().max(255).nullable().optional(), rating: z.number().min(0).max(10), overview: z.string().max(1200).nullable().optional() })).mutation(async ({ ctx, input }) => {
      const conversation = await db.getOrCreateConversation(ctx.user.id, input.otherUserId);
      if (!conversation) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Conversation unavailable' });
      return db.createChatMessage({ conversationId: conversation.id, senderId: ctx.user.id, text: null, sharedMediaType: input.mediaType, sharedMediaId: input.mediaId, sharedTitle: input.title, sharedPosterPath: input.posterPath ?? null, sharedRating: Math.round(input.rating * 10), sharedOverview: input.overview ?? null }, input.otherUserId);
    }),
    sendAttachment: protectedProcedure.input(z.object({ otherUserId: z.number().int().positive(), base64: z.string().max(14_000_000).optional(), externalUrl: z.string().url().max(2000).optional(), mediaType: z.enum(['image', 'gif', 'audio']), mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/m4a', 'audio/mp4', 'audio/webm', 'audio/mpeg']), size: z.number().int().nonnegative().max(10_000_000), replyToId: z.number().int().positive().optional() }).refine((input) => Boolean(input.base64) !== Boolean(input.externalUrl), { message: 'Provide exactly one attachment source' })).mutation(async ({ ctx, input }) => {
      const conversation = await db.getOrCreateConversation(ctx.user.id, input.otherUserId);
      if (!conversation) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Conversation unavailable' });
      if (input.externalUrl) {
        if (input.mediaType !== 'gif') throw new TRPCError({ code: 'BAD_REQUEST', message: 'External URLs are only allowed for GIFs' });
        let hostname = '';
        try { hostname = new URL(input.externalUrl).hostname.toLowerCase(); } catch { throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid external media URL' }); }
        const isGiphyHost = hostname === 'giphy.com' || hostname.endsWith('.giphy.com');
        if (!isGiphyHost) throw new TRPCError({ code: 'BAD_REQUEST', message: 'GIF URL must be hosted by GIPHY' });
        return db.createChatMessage({ conversationId: conversation.id, senderId: ctx.user.id, text: null, mediaType: 'gif', mediaUrl: input.externalUrl, mediaKey: null, mediaMimeType: 'image/gif', mediaSize: null, replyToId: input.replyToId ?? null }, input.otherUserId);
      }
      const buffer = Buffer.from(input.base64!, 'base64');
      if (buffer.length > 10_000_000) throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Attachment is too large' });
      const extension = input.mediaType === 'audio' ? 'm4a' : input.mediaType === 'gif' ? 'gif' : input.mimeType.split('/')[1] ?? 'jpg';
      const uploaded = await storagePut(`chat/${ctx.user.id}/${Date.now()}.${extension}`, buffer, input.mimeType);
      return db.createChatMessage({ conversationId: conversation.id, senderId: ctx.user.id, text: null, mediaType: input.mediaType, mediaUrl: uploaded.url, mediaKey: uploaded.key, mediaMimeType: input.mimeType, mediaSize: input.size, replyToId: input.replyToId ?? null }, input.otherUserId);
    }),
    sendImage: protectedProcedure.input(z.object({ otherUserId: z.number().int().positive(), base64: z.string().min(1).max(10_000_000), mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']), size: z.number().int().positive().max(8_000_000), replyToId: z.number().int().positive().optional() })).mutation(async ({ ctx, input }) => {
      const conversation = await db.getOrCreateConversation(ctx.user.id, input.otherUserId);
      if (!conversation) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Conversation unavailable' });
      const buffer = Buffer.from(input.base64, 'base64');
      if (buffer.length > 8_000_000) throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Image is too large' });
      const uploaded = await storagePut(`chat/${ctx.user.id}/${Date.now()}.jpg`, buffer, input.mimeType);
      return db.createChatMessage({ conversationId: conversation.id, senderId: ctx.user.id, text: null, mediaType: 'image', mediaUrl: uploaded.url, mediaKey: uploaded.key, mediaMimeType: input.mimeType, mediaSize: input.size, replyToId: input.replyToId ?? null }, input.otherUserId);
    }),
  }),
  library: router({
    mine: protectedProcedure.query(({ ctx }) => db.listUserMediaStatuses(ctx.user.id)),
    getStatus: protectedProcedure.input(z.object({ mediaType: z.enum(["movie", "tv", "book", "comic", "game"]), mediaId: z.number().int().positive(), mediaSource: z.literal("hardcover").optional() })).query(({ ctx, input }) => db.getUserMediaStatus(ctx.user.id, input.mediaType, input.mediaId, input.mediaSource)),
    setStatus: protectedProcedure.input(z.object({
      mediaType: z.enum(["movie", "tv", "book", "comic", "game"]),
      mediaId: z.number().int().positive(),
      mediaSource: z.literal("hardcover").optional(),
      title: z.string().trim().min(1).max(255),
      posterPath: z.string().max(255).nullable().optional(),
      status: z.enum(["watched", "watching", "watchlist"]),
    })).mutation(({ ctx, input }) => db.upsertMediaStatus({
      userId: ctx.user.id,
      mediaType: input.mediaType,
      mediaId: input.mediaId,
      mediaSource: input.mediaSource ?? null,
      title: input.title,
      posterPath: input.posterPath ?? null,
      status: input.status,
    })),
    removeStatus: protectedProcedure.input(z.object({ mediaType: z.enum(["movie", "tv", "book", "comic", "game"]), mediaId: z.number().int().positive(), mediaSource: z.literal("hardcover").optional() })).mutation(async ({ ctx, input }) => {
      await db.deleteMediaStatus(ctx.user.id, input.mediaType, input.mediaId, input.mediaSource);
      return { success: true } as const;
    }),
  }),
  books: router({
    trending: publicProcedure
      .input(z.object({ limit: z.number().int().min(1).max(100).default(100) }).optional())
      .query(async ({ input }) => {
        try {
          return await getHardcoverTrendingBooks(input?.limit ?? 100);
        } catch (error) {
          if (error instanceof HardcoverError) throw new TRPCError({ code: error.status === 401 || error.status === 403 ? "PRECONDITION_FAILED" : error.status === 429 ? "TOO_MANY_REQUESTS" : "BAD_GATEWAY", message: error.message });
          throw new TRPCError({ code: "BAD_GATEWAY", message: "تعذر تحميل الكتب الرائجة من Hardcover." });
        }
      }),
    search: publicProcedure
      .input(z.object({ query: z.string().trim().min(2).max(120), page: z.number().int().min(1).max(1000).default(1), limit: z.number().int().min(1).max(20).default(20) }))
      .query(async ({ input }) => {
        try {
          return await searchHardcoverBooks(input.query, input.page, input.limit);
        } catch (error) {
          if (error instanceof HardcoverError) {
            const code = error.status === 404 ? "NOT_FOUND" : error.status === 401 || error.status === 403 ? "PRECONDITION_FAILED" : error.status === 429 ? "TOO_MANY_REQUESTS" : error.message.includes("مهلة") ? "TIMEOUT" : "BAD_GATEWAY";
            throw new TRPCError({ code, message: error.message });
          }
          throw new TRPCError({ code: "BAD_GATEWAY", message: "تعذر الاتصال بمصدر الكتب Hardcover." });
        }
      }),
    detail: publicProcedure
      .input(z.object({ workId: z.number().int().positive().max(2_147_483_647) }))
      .query(async ({ input }) => {
        try {
          return await getHardcoverBook(input.workId);
        } catch (error) {
          if (error instanceof HardcoverError) {
            const code = error.status === 404 ? "NOT_FOUND" : error.status === 401 || error.status === 403 ? "PRECONDITION_FAILED" : error.status === 429 ? "TOO_MANY_REQUESTS" : error.message.includes("مهلة") ? "TIMEOUT" : "BAD_GATEWAY";
            throw new TRPCError({ code, message: error.message });
          }
          throw new TRPCError({ code: "BAD_GATEWAY", message: "تعذر جلب تفاصيل الكتاب من Hardcover." });
        }
      }),
    author: publicProcedure
      .input(z.object({ author: z.string().trim().min(1).max(160), excludeWorkId: z.number().int().positive(), limit: z.number().int().min(1).max(50).default(50) }))
      .query(async ({ input }) => {
        try {
          return await getHardcoverAuthorBooks(input.author, input.excludeWorkId, input.limit);
        } catch (error) {
          if (error instanceof HardcoverError) throw new TRPCError({ code: error.status === 429 ? "TOO_MANY_REQUESTS" : "BAD_GATEWAY", message: error.message });
          throw new TRPCError({ code: "BAD_GATEWAY", message: "تعذر تحميل كتب المؤلف من Hardcover." });
        }
      }),
    similar: publicProcedure
      .input(z.object({ workId: z.number().int().positive(), subjects: z.array(z.string().trim().min(1).max(80)).max(8).default([]), authorName: z.string().trim().max(160).optional(), limit: z.number().int().min(1).max(20).default(20) }))
      .query(async ({ input }) => {
        try {
          return await getHardcoverSimilarBooks(input.workId, input.subjects, input.authorName, input.limit);
        } catch (error) {
          if (error instanceof HardcoverError) throw new TRPCError({ code: error.status === 429 ? "TOO_MANY_REQUESTS" : "BAD_GATEWAY", message: error.message });
          throw new TRPCError({ code: "BAD_GATEWAY", message: "تعذر تحميل الكتب المشابهة من Hardcover." });
        }
      }),
  }),
  comics: router({
    trending: publicProcedure.input(z.object({ limit: z.number().int().min(1).max(100).default(100) }).optional()).query(async ({ input }) => {
      try { return await getTrendingComicVine(input?.limit ?? 12); }
      catch (error) { throw new TRPCError({ code: error instanceof ComicVineError && (error.status === 401 || error.status === 403) ? "PRECONDITION_FAILED" : "BAD_GATEWAY", message: error instanceof ComicVineError ? error.message : "تعذر تحميل الكوميك الرائجة." }); }
    }),
    search: publicProcedure.input(z.object({ query: z.string().trim().min(2).max(120), page: z.number().int().min(1).max(100).default(1), limit: z.number().int().min(1).max(20).default(20) })).query(async ({ input }) => {
      try { return await searchComicVine(input.query, input.page, input.limit); }
      catch (error) { throw new TRPCError({ code: "BAD_GATEWAY", message: error instanceof ComicVineError ? error.message : "تعذر البحث في Comic Vine." }); }
    }),
    detail: publicProcedure.input(z.object({ id: z.number().int().positive(), resourceType: z.enum(["issue", "volume"]).optional() })).query(async ({ input }) => {
      try { return await getComicVineComic(input.id, input.resourceType); }
      catch (error) { throw new TRPCError({ code: error instanceof ComicVineError && error.status === 404 ? "NOT_FOUND" : "BAD_GATEWAY", message: error instanceof ComicVineError ? error.message : "تعذر جلب تفاصيل الكوميك." }); }
    }),
    similar: publicProcedure.input(z.object({ id: z.number().int().positive(), title: z.string().min(1), publisher: z.string().nullable().optional(), limit: z.number().int().min(1).max(12).default(8) })).query(async ({ input }) => {
      try { return await getSimilarComicVine(input.id, input.title, input.publisher ?? null, input.limit); }
      catch (error) { throw new TRPCError({ code: "BAD_GATEWAY", message: error instanceof ComicVineError ? error.message : "تعذر تحميل الكوميك المشابهة." }); }
    }),
  }),
  games: router({
    trending: publicProcedure.input(z.object({ page: z.number().int().min(1).max(100).default(1), limit: z.number().int().min(1).max(40).default(20) }).optional()).query(async ({ input }) => fetchFilteredRawgGames({ ordering: "-added", page: input?.page ?? 1, page_size: input?.limit ?? 20 })),
    search: publicProcedure.input(z.object({ query: z.string().trim().min(2).max(100), page: z.number().int().min(1).max(100).default(1), limit: z.number().int().min(1).max(40).default(20) })).query(async ({ input }) => fetchFilteredRawgGames({ search: input.query, page: input.page, page_size: input.limit })),
    detail: publicProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
      const game = await fetchRawgResource("/games/" + input.id) as any;
      if (!isAllowedVideoGame(game)) throw new TRPCError({ code: "NOT_FOUND", message: "هذه اللعبة غير متاحة في Blinkr." });
      return game;
    }),
    screenshots: publicProcedure.input(z.object({ id: z.number().int().positive(), page: z.number().int().min(1).max(20).default(1) })).query(async ({ input }) => {
      const game = await fetchRawgResource("/games/" + input.id) as any;
      if (!isAllowedVideoGame(game)) throw new TRPCError({ code: "NOT_FOUND", message: "هذه اللعبة غير متاحة في Blinkr." });
      return fetchRawgResource("/games/" + input.id + "/screenshots", { page: input.page, page_size: 20 });
    }),
  }),
  tmdb: router({
    get: publicProcedure
      .input(z.object({ path: tmdbPathSchema, params: tmdbParamsSchema.default({}) }))
      .query(({ input }) => fetchTmdbResource(input.path, input.params)),
  }),
});

export type AppRouter = typeof appRouter;
