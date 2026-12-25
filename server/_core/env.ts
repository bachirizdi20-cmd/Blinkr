const configuredCorsOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  supabaseUrl: process.env.SUPABASE_URL ?? "https://cwedxlfrhzsgfgkywlxx.supabase.co",
  supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_hh_ZB_pLfI9mj611p1LNVQ_oAsO_4gu",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  corsAllowedOrigins: Array.from(new Set([
    "https://bachirizdi20-cmd.github.io",
    ...configuredCorsOrigins,
  ])),
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  tmdbApiReadToken: process.env.TMDB_API_READ_TOKEN ?? "",
  hardcoverApiToken: [process.env.Hardcover_API, process.env.HARDCOVER_API_TOKEN, process.env.HARDCOVER_API_KEY].find((value) => Boolean(value?.trim()))?.trim() ?? "",
  comicVineApiKey: process.env.COMICVIN_API ?? process.env.COMICVINE_API_KEY ?? process.env.COMIC_VINE_API_KEY ?? process.env.ComicVine_API ?? process.env.Comic_Vine_API ?? process.env.Comic_Vine ?? "",
  // Keep the public Firebase project ID as a safe fallback so Google sessions
  // continue to verify if Render's optional variable is missing after deploy.
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID?.trim() || "blinkr-c7f8d",
  databaseHostOverride: process.env.DATABASE_HOST_OVERRIDE ?? "",
  databasePortOverride: process.env.DATABASE_PORT_OVERRIDE ?? "",
  // OCI Object Storage (S3-compatible API) - used to replace Manus Forge storage
  // when self-hosting outside the Manus platform.
  s3Endpoint: process.env.S3_ENDPOINT ?? "",
  s3Region: process.env.S3_REGION ?? "",
  s3Bucket: process.env.S3_BUCKET ?? "",
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
};
