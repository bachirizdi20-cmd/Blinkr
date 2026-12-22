import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";

const configuredDatabaseUrl = process.env.DATABASE_URL;
const databaseHostOverride = process.env.DATABASE_HOST_OVERRIDE?.trim() ?? "";
const databasePortOverride = process.env.DATABASE_PORT_OVERRIDE?.trim() ?? "";

if (!configuredDatabaseUrl) {
  console.error("[Database] DATABASE_URL is required before applying migrations");
  process.exit(1);
}

function resolveMigrationDatabaseUrl(connectionString: string) {
  if (!databaseHostOverride && !databasePortOverride) return connectionString;

  const connectionUrl = new URL(connectionString);
  if (databaseHostOverride) {
    if (!/^[A-Za-z0-9.-]+$/.test(databaseHostOverride)) {
      throw new Error("DATABASE_HOST_OVERRIDE must be a host name");
    }
    connectionUrl.hostname = databaseHostOverride;
  }
  if (databasePortOverride) {
    const numericPort = Number(databasePortOverride);
    if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) {
      throw new Error("DATABASE_PORT_OVERRIDE must be a valid TCP port");
    }
    connectionUrl.port = String(numericPort);
  }
  return connectionUrl.toString();
}

let databaseUrl: string;
try {
  databaseUrl = resolveMigrationDatabaseUrl(configuredDatabaseUrl);
  const safeTarget = new URL(databaseUrl);
  console.log("[Database] Migration target configured", {
    host: safeTarget.hostname,
    port: safeTarget.port || "default",
  });
} catch (error) {
  console.error("[Database] Invalid database connection configuration", {
    message: error instanceof Error ? error.message : "Unknown configuration error",
  });
  process.exit(1);
}

const db = drizzle(databaseUrl);

function getSafeErrorChain(error: unknown) {
  const chain: Array<Record<string, string | number | undefined>> = [];
  let current: unknown = error;

  for (let depth = 0; depth < 3 && current && typeof current === "object"; depth += 1) {
    const item = current as { name?: unknown; code?: unknown; errno?: unknown; sqlState?: unknown; cause?: unknown };
    chain.push({
      name: typeof item.name === "string" ? item.name : undefined,
      code: typeof item.code === "string" ? item.code : undefined,
      errno: typeof item.errno === "number" ? item.errno : undefined,
      sqlState: typeof item.sqlState === "string" ? item.sqlState : undefined,
    });
    current = item.cause;
  }

  return chain;
}

async function main() {
  try {
    console.log("[Database] Applying pending schema migrations");
    await migrate(db, { migrationsFolder: "./drizzle" });
    console.log("[Database] Schema migrations complete");
  } catch (error) {
    console.error("[Database] Migration failed", { errorChain: getSafeErrorChain(error) });
    process.exitCode = 1;
  } finally {
    await db.$client.end();
  }
}

void main();
