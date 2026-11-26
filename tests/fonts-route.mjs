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
