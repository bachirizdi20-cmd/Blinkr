import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  toggleHistoricalPersonFavorite: vi.fn(),
  createHistoricalOpinion: vi.fn(),
}));

vi.mock("../server/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../server/db")>();
  return {
    ...actual,
    toggleHistoricalPersonFavorite: dbMocks.toggleHistoricalPersonFavorite,
    createHistoricalOpinion: dbMocks.createHistoricalOpinion,
  };
});

import { appRouter } from "../server/routers";

const context = (user: Record<string, unknown> | null) => ({
  req: {} as never,
  res: {} as never,
  user: user as never,
});

describe("historical people social procedures", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("persists a favorite and returns the saved state", async () => {
    dbMocks.toggleHistoricalPersonFavorite.mockResolvedValue({ favorite: true });
    const caller = appRouter.createCaller(context({ id: 21, role: "user" }));

    await expect(caller.historicalPeople.toggleFavorite({
      personSlug: "ada-lovelace",
      personName: "Ada Lovelace",
      imageUrl: null,
    })).resolves.toEqual({ favorite: true });

    expect(dbMocks.toggleHistoricalPersonFavorite).toHaveBeenCalledWith({
      userId: 21,
      personSlug: "ada-lovelace",
      personName: "Ada Lovelace",
      imageUrl: null,
    });
  });

  it("persists removal when the favorite is toggled off", async () => {
    dbMocks.toggleHistoricalPersonFavorite.mockResolvedValue({ favorite: false });
    const caller = appRouter.createCaller(context({ id: 21, role: "user" }));

    await expect(caller.historicalPeople.toggleFavorite({
      personSlug: "ada-lovelace",
      personName: "Ada Lovelace",
    })).resolves.toEqual({ favorite: false });
  });

  it("publishes an opinion for the authenticated user and selected person", async () => {
    dbMocks.createHistoricalOpinion.mockResolvedValue({ success: true });
    const caller = appRouter.createCaller(context({ id: 21, role: "user" }));

    await expect(caller.historicalPeople.publishOpinion({
      personSlug: "ada-lovelace",
      personName: "Ada Lovelace",
      text: "Her work influenced the development of computing.",
    })).resolves.toEqual({ success: true });

    expect(dbMocks.createHistoricalOpinion).toHaveBeenCalledWith({
      userId: 21,
      personSlug: "ada-lovelace",
      personName: "Ada Lovelace",
      text: "Her work influenced the development of computing.",
    });
  });

  it("rejects favorite and opinion writes without authentication", async () => {
    const caller = appRouter.createCaller(context(null));

    await expect(caller.historicalPeople.toggleFavorite({
      personSlug: "ada-lovelace",
      personName: "Ada Lovelace",
    })).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    await expect(caller.historicalPeople.publishOpinion({
      personSlug: "ada-lovelace",
      personName: "Ada Lovelace",
      text: "An opinion.",
    })).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    expect(dbMocks.toggleHistoricalPersonFavorite).not.toHaveBeenCalled();
    expect(dbMocks.createHistoricalOpinion).not.toHaveBeenCalled();
  });
});
