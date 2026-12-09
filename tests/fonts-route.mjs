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
 * Refuses every request to an origin other than the test server's own (baseURL) and, unless fonts is false, the two
 * font hosts. By origin, not by host name: another port of this machine (a local back end of the ordering page, say)
 * is another origin, and is refused like any outside host. Call it in the test, after the fixtures have set up their
 * routes. Answers the list the refused URLs are added to.
 */
export async function refuseOtherOrigins(context, baseURL, { fonts = true } = {}) {
  const allowed = new Set([new URL(baseURL).origin, ...(fonts ? FONT_ORIGINS : [])]);
  const refused = [];
  await context.route(
    (url) => !allowed.has(url.origin),
    (route) => {
      refused.push(route.request().url());
      return route.abort();
    },
  );
  return refused;
}
