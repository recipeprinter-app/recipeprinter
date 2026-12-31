import dns, { type LookupAddress, type LookupOptions } from "node:dns";
import { Agent, fetch as fetchThrough } from "undici";
import { isBlockedAddress } from "@/lib/server/publicAddress";
import { publicHttpUrlProblem } from "@/lib/server/publicUrl";
import type { Deadline } from "@/lib/server/requestDeadline";

/**
 * The one way this server fetches an address somebody else chose: a link a cook pasted, a photo a
 * page named, or wherever either redirects to.
 *
 * Every hop is checked twice. `publicHttpUrlProblem` looks the name up and refuses a private
 * answer before anything is sent. The connection then looks the name up again, and whoever owns the
 * name can answer that one differently (a public address first, 127.0.0.1 a moment later), so the
 * address actually connected to is checked too. Until 2026-12-31 only the first check existed, in
 * three copies of this loop, and a name like that had `/api/pdf-link` read a server inside our own
 * network and hand back what it said.
 *
 * `undici` is the library Node's own `fetch` is made of, so a site sees the same request as before;
 * it is a dependency only because Node doesn't expose the connection's lookup. lib/server/
 * publicFetch.test.ts fails when a route fetches such an address any other way.
 */

class PrivateAddressError extends Error {}

type LookupDone = (error: Error | null, address: string | LookupAddress[], family?: number) => void;

/** DNS for the connection itself: refuses the name when any of its addresses isn't public. */
function publicLookup(hostname: string, options: LookupOptions, done: LookupDone): void {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return done(error, []);
    if (addresses.length === 0 || addresses.some(({ address }) => isBlockedAddress(address))) {
      return done(new PrivateAddressError("not a public address"), []);
    }
    if (options.all) return done(null, addresses);
    done(null, addresses[0].address, addresses[0].family);
  });
}

const publicOnly = new Agent({ connect: { lookup: publicLookup as never } });

export type PublicFetchOutcome =
  | { kind: "response"; response: Response }
  /** Not an address we fetch: not http(s), or not on the public internet. */
  | { kind: "refused"; problem: "scheme" | "private" }
  /** A redirect that doesn't say where to. */
  | { kind: "lost" }
  | { kind: "too_many_redirects" };

/**
 * Fetches `start`, following redirects by hand so that every hop is checked. Throws when a site
 * can't be reached or runs out of time, as `fetch` does.
 */
export async function fetchPublicUrl(
  start: URL,
  {
    headers,
    maxRedirects,
    hopTimeoutMs,
    deadline,
  }: {
    /** The same for every hop, or worked out from the address being asked. */
    headers: Record<string, string> | ((url: URL) => Record<string, string>);
    maxRedirects: number;
    /** Per hop, and it bounds reading the body too: aborting a fetch errors its stream. */
    hopTimeoutMs: number;
    deadline: Deadline;
  },
): Promise<PublicFetchOutcome> {
  let current = start;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const problem = await publicHttpUrlProblem(current);
    if (problem) return { kind: "refused", problem };

    let response: Response;
    try {
      response = (await fetchThrough(current, {
        headers: typeof headers === "function" ? headers(current) : headers,
        redirect: "manual",
        signal: deadline.signal(hopTimeoutMs),
        dispatcher: publicOnly,
      })) as unknown as Response;
    } catch (error) {
      if (error instanceof Error && error.cause instanceof PrivateAddressError) {
        return { kind: "refused", problem: "private" };
      }
      throw error;
    }

    if (response.status < 300 || response.status >= 400) return { kind: "response", response };
    const location = response.headers.get("location");
    void response.body?.cancel();
    if (!location) return { kind: "lost" };
    current = new URL(location, current);
  }
  return { kind: "too_many_redirects" };
}
