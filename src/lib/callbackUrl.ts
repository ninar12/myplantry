// Where to go after signing in: the ?callbackUrl= the page was opened with (e.g. a
// pantry invite link), but only same-site paths so it can't bounce users elsewhere.
export function callbackUrlFromLocation(search: string, fallback = "/dashboard"): string {
  const value = new URLSearchParams(search).get("callbackUrl")
  if (value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) return value
  return fallback
}
