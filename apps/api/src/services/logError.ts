/**
 * Logs what went wrong without the extra fields of an error: Node adds the
 * address it could not read, and PostgreSQL the row it refused. Those can hold
 * a position or a device token. The privacy page says we don't keep them.
 */
export function logError(context: string, error: unknown) {
  const parts: string[] = [];
  for (let current = error; current instanceof Error;) {
    const { code } = current as { code?: unknown };
    parts.push(`${current.stack}${code ? ` (${String(code)})` : ""}`);
    current = current.cause;
  }
  console.error(context, parts.join("\nCaused by: ") || "Unknown error");
}
