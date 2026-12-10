// Serves Google Fonts requests from tests/fixtures/fonts, so tests and screenshots are hermetic and use the real fonts.
import { readFile } from 'node:fs/promises';

const dir = new URL('./fixtures/fonts/', import.meta.url);

export async function routeFonts(context) {
  await context.route('https://fonts.googleapis.com/**', async (route) =>
    route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: await readFile(new URL('fonts.css', dir)) }),
  );
  await context.route('https://fonts.gstatic.com/fixture/*', async (route) => {
    const name = route.request().url().split('/').pop();
    return route.fulfill({ status: 200, contentType: 'font/woff2', body: await readFile(new URL(name, dir)) });
  });
}

/** Hosts a test is allowed to talk to (everything else counts as a failed/unexpected request). */
export const ALLOWED_HOSTS = ['localhost', '127.0.0.1', 'fonts.googleapis.com', 'fonts.gstatic.com'];

/** The two font hosts as origins (routeFonts answers their requests from the fixtures). */
export const FONT_ORIGINS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

/**
 * The belt under every guard below (playwright.config.js starts every browser with it): no host name resolves but
 * localhost and 127.0.0.1, so a request to any outside name fails in the browser before anything leaves this machine,
 * whatever a test forgot and whatever got past a route. It does not cover another port of this machine: that is what
 * refuseOtherOrigins() is for.
 */
export const NO_OUTSIDE_NAMES = '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1';

/**
 * Refuses every request to an origin other than the test server's own (baseURL) and, unless fonts is false, the two
 * font hosts. By origin, not by host name: another port of this machine (a local back end of the ordering page, say)
 * is another origin, and is refused like any outside host. The context fixture in tests/e2e/fixtures.js sets it for
 * every test, so no test has a line to forget; a test that makes a context of its own calls it itself. A route set
 * later (a faked endpoint, say) still answers first. Answers the list the refused URLs are added to (refused, if
 * given).
 *
 * A route holds a request only while its tab lives: when a tab is closed while its page is still loading, the browser
 * can let a held request go on its way (seen for the fonts and for the ordering page's first call). So a test never
 * closes a tab that may still be loading while its context lives: it closes the whole context, or waits for the
 * refusal it expects, or lets the page settle first. NO_OUTSIDE_NAMES is the belt for the day one forgets.
 */
export async function refuseOtherOrigins(context, baseURL, { fonts = true, refused = [] } = {}) {
  const allowed = new Set([new URL(baseURL).origin, ...(fonts ? FONT_ORIGINS : [])]);
  await context.route(
    (url) => !allowed.has(url.origin),
    (route) => {
      refused.push(route.request().url());
      return route.abort();
    },
  );
  return refused;
}
