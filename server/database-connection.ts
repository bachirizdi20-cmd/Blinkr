/**
 * Build mysql2 connection options from DATABASE_URL.
 * TiDB Cloud Starter public endpoints require TLS; enable it with DATABASE_SSL=true.
 */
export function getDatabaseConnectionOptions(
  connectionString: string,
  hostOverride = "",
  portOverride = "",
  enableTls = false,
) {
  const connectionUrl = new URL(connectionString);
  const host = hostOverride.trim();
  const port = portOverride.trim();

  if (host) {
    if (!/^[A-Za-z0-9.-]+$/.test(host)) {
      throw new Error("DATABASE_HOST_OVERRIDE must be a host name");
    }
    connectionUrl.hostname = host;
  }

  if (port) {
    const numericPort = Number(port);
    if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) {
      throw new Error("DATABASE_PORT_OVERRIDE must be a valid TCP port");
    }
    connectionUrl.port = String(numericPort);
  }

  const database = decodeURIComponent(connectionUrl.pathname.replace(/^\\/+/, ""));
  if (!database) {
    throw new Error("DATABASE_URL must include a database name");
  }

  return {
    host: connectionUrl.hostname,
    port: connectionUrl.port ? Number(connectionUrl.port) : 3306,
    user: decodeURIComponent(connectionUrl.username),
    password: decodeURIComponent(connectionUrl.password),
    database,
    ...(enableTls ? { ssl: { minVersion: "TLSv1.2" as const } } : {}),
  };
}
