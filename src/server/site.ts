/** Links are built from configuration, never from the request, so a forged Host header cannot change them. */
export const siteUrl = () =>
  process.env.BETTER_AUTH_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3210");
