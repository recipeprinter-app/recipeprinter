import type { Deadline } from "@/lib/server/requestDeadline";

const HOP_TIMEOUT_MS = 3_000;
const MAX_HOPS = 3;

const FACEBOOK_HOSTS: ReadonlySet<string> = new Set(["facebook.com", "www.facebook.com", "m.facebook.com"]);

function onFacebook(url: URL): boolean {
  return url.protocol === "https:" && FACEBOOK_HOSTS.has(url.hostname);
}

export function isFacebookShareLink(url: URL): boolean {
  return onFacebook(url) && url.pathname.startsWith("/share/");
}

/** A reel, post, photo or video: something with a caption to read, unlike a profile. */
function isPost(url: URL): boolean {
  return (
    onFacebook(url) &&
    /^\/(reel\/\d|permalink\.php|story\.php|photo|watch|groups\/[^/]+\/(permalink|posts)\/|[^/]+\/(posts|videos|photos)\/)/.test(
      url.pathname,
    )
  );
}

/** The post's own address, without what Facebook added about this click. */
function withoutShareTracking(post: URL): URL {
  const clean = new URL(post);
  clean.searchParams.delete("rdid");
  clean.searchParams.delete("share_url");
  return clean;
}

/**
 * The post a facebook.com/share/ link stands for, or null when Facebook won't say.
 *
 * Facebook sends CookPilot's network to its login page instead of the post
 * (from 2026-12-11, and again from 12-27), while other networks get the post's
 * address in one redirect. Only the redirect is asked for here; CookPilot still
 * reads the post.
 *
 * Sends no browser User-Agent: Facebook answers 400 to one that arrives
 * without the rest of a browser's headers, and redirects a plain request.
 */
export async function resolveFacebookShareLink(share: URL, deadline: Deadline): Promise<URL | null> {
  let current = share;
  try {
    for (let hop = 0; hop < MAX_HOPS; hop += 1) {
      const response = await fetch(current, { redirect: "manual", signal: deadline.signal(HOP_TIMEOUT_MS) });
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (!location) return null;

      let next = new URL(location, current);
      if (!onFacebook(next)) return null;
      if (next.pathname.startsWith("/login")) {
        const waitingOn = next.searchParams.get("next");
        if (!waitingOn) return null;
        next = new URL(waitingOn, next);
        return isPost(next) ? withoutShareTracking(next) : null;
      }
      if (isPost(next)) return withoutShareTracking(next);
      if (!isFacebookShareLink(next)) return null;
      current = next;
    }
  } catch (err) {
    console.warn(`parse: facebook share link unreachable  err=${err instanceof Error ? err.name : "unknown"}`);
  }
  return null;
}
