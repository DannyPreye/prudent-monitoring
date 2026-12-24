/** Keeps a path inside this site. Anything else, such as another website, becomes the home page. */
export function insidePath(to: unknown): string {
  if (typeof to !== "string" || !to.startsWith("/") || /[\\\u0000-\u001f]/.test(to)) return "/";
  try {
    const here = "http://here.invalid",
      url = new URL(to, here);
    return url.origin === here ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}
