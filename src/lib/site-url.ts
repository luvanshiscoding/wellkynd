const DEFAULT_SITE_URL = "http://localhost:8080";

function stripTrailingSlash(value: string) {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}

export const SITE_URL = stripTrailingSlash(
  import.meta.env.VITE_APP_URL ||
    process.env.VITE_APP_URL ||
    process.env.APP_URL ||
    DEFAULT_SITE_URL,
);

export function absoluteUrl(path = "/") {
  return new URL(path, `${SITE_URL}/`).toString();
}
