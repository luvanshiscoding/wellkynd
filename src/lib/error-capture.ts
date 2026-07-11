let lastError: unknown;

function capture(err: unknown) {
  lastError = err;
}

if (typeof globalThis !== "undefined") {
  const g = globalThis as unknown as { addEventListener?: (t: string, cb: (e: unknown) => void) => void };
  g.addEventListener?.("error", (e) => capture((e as { error?: unknown }).error ?? e));
  g.addEventListener?.("unhandledrejection", (e) => capture((e as { reason?: unknown }).reason ?? e));
}

export function consumeLastCapturedError(): unknown {
  const err = lastError;
  lastError = undefined;
  return err;
}
