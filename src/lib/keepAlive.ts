import { after } from "next/server"

// iPhones suspend Safari (and home-screen apps) almost as soon as you switch apps or
// lock the screen, which drops any in-flight fetch. Wrapping a route's AI work in this
// hands the promise to Next's `after()` (Vercel's waitUntil under the hood), so the
// function stays alive until the work finishes and its result is saved, even if
// nobody is left to read the response. The caller still awaits the returned promise
// normally, so a client that does stay connected gets the result as before.
export function keepAlive<T>(work: Promise<T>): Promise<T> {
  try {
    after(work.then(() => undefined, () => undefined))
  } catch {
    // Outside a request scope (unit tests, scripts) there's nothing to extend.
  }
  return work
}
