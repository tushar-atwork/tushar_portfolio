/**
 * Generic monitoring wrapper. Provider-agnostic and Sentry-ready: to add
 * Sentry later, implement `MonitoringSink` and call `setMonitoringSink()`
 * once at startup (e.g. from instrumentation.ts). Logs are structured JSON and
 * redact anything that looks like PII or a secret.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogContext = Record<string, unknown>;

export interface MonitoringSink {
  captureException(error: unknown, context?: LogContext): void;
}

const SENSITIVE_KEY =
  /pass(word)?|secret|token|authorization|cookie|session|hash|api[-_]?key|email|^ip$|ip_?address|phone|body|content/i;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY.test(k) ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
  }
  if (typeof value === "string" && value.length > 500) return `${value.slice(0, 500)}…`;
  return value;
}

let sink: MonitoringSink | undefined;

export function setMonitoringSink(next: MonitoringSink | undefined): void {
  sink = next;
}

function describeError(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error) return { name: error.name, message: error.message, stack: error.stack };
  return { name: "NonError", message: String(error) };
}

export function log(level: LogLevel, message: string, context?: LogContext): void {
  const line = JSON.stringify({
    level,
    message,
    time: new Date().toISOString(),
    ...(context ? { context: redact(context) } : {}),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export function captureException(error: unknown, context?: LogContext): void {
  log("error", "exception", { error: describeError(error), ...context });
  try {
    sink?.captureException(error, context ? (redact(context) as LogContext) : undefined);
  } catch {
    // Monitoring must never break a request.
  }
}
