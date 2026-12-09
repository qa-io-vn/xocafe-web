// The web delivery ordering page at <site>/dat-mon/: a single-page app built elsewhere (the shared ordering code, with
// the brand's private settings) and committed here prebuilt in prebuilt/dat-mon/. The site's build copies the folder
// into dist/dat-mon/ byte for byte, after checking it: the folder has its own index.html with its own strict
// Content-Security-Policy (it talks only to the ordering system over https), asks not to be indexed, holds nothing
// that looks secret, never the earlier name, only the file types a built page has, and every script and style sheet
// its own files name. A build that fails a check stops the site's build, so the Pages workflow never publishes it.
// No folder (or an empty one), no page: that is how the page is taken down, and the site builds with its Zalo buttons.
// A folder that holds files but no index.html is a damaged page, not a take-down: it stops the build too.
//
// DAT_MON_DIR names another folder (tests and local runs only) and DAT_MON_ALLOW_LOOPBACK=1 lets its CSP reach a local
// stack (http://127.0.0.1 or http://localhost): a local test build, never one to publish.
import { cp, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Where the prebuilt page lives in the repository, and where it is served from in the site. */
export const DAT_MON_SOURCE = path.join(root, 'prebuilt', 'dat-mon');
export const DAT_MON_FOLDER = 'dat-mon';

/** What a built page may hold: its document, scripts, styles, drawings, fonts and data. */
const FILE_TYPES = /\.(html|js|css|svg|woff2|png|webp|json|txt|ico)$/;
const TEXT_TYPES = /\.(html|js|css|svg|json|txt)$/;
/** Anything that looks like a secret: the keys of the ordering system, private keys, JWTs, tokens of other services. */
export const SECRET_PATTERNS = [
  /sb_secret_/,
  /service_role/,
  /SUPABASE_SECRET/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/,
  /AKIA[0-9A-Z]{16}/,
  /ghp_[0-9A-Za-z]{30,}/,
  /github_pat_[0-9A-Za-z_]{30,}/,
];
/**
 * A script or style sheet named by one of the page's own files, as a build writes it: a quoted relative path
 * ("./cart-screen-JMLAP31J.js" for a screen the entry script loads only when it is opened).
 */
const LOADS = /["'`](\.{1,2}\/[\w./-]+\.(?:js|css))["'`]/g;
const HTTPS_ORIGIN = /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?$/;
const LOOPBACK_ORIGIN = /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/;

/** Every file of a folder, as paths relative to it with forward slashes. */
export async function filesOf(dir) {
  return (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath ?? entry.path, entry.name)).split(path.sep).join('/'))
    .sort();
}

/** The page's CSP directives, from its index.html; null without one. */
export function cspOf(html) {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
  if (!m) return null;
  return Object.fromEntries(
    m[1].replaceAll('&#39;', "'").split(';').map((s) => s.trim()).filter(Boolean).map((s) => s.split(/\s+/)).map(([k, ...v]) => [k, v]),
  );
}

/** What is wrong with a prebuilt ordering page (an empty list: it may be shipped). */
export async function datMonProblems(dir, { allowLoopback = false } = {}) {
  const problems = [];
  let files;
  try {
    files = await filesOf(dir);
  } catch {
    return [`${dir} cannot be read`];
  }
  if (!files.includes('index.html')) return ['the ordering page has no index.html'];
  for (const f of files) if (!FILE_TYPES.test(f)) problems.push(`${f}: a file type a built page does not hold`);
  const html = await readFile(path.join(dir, 'index.html'), 'utf8');
  const csp = cspOf(html);
  if (csp === null) problems.push('index.html: no Content-Security-Policy meta');
  else {
    if ((csp['default-src'] ?? []).join(' ') !== "'none'") problems.push("index.html: default-src is not 'none'");
    if ((csp['script-src'] ?? []).join(' ') !== "'self'") problems.push("index.html: script-src is not 'self'");
    const connect = csp['connect-src'] ?? [];
    if (connect.length === 0) problems.push('index.html: connect-src names no ordering system');
    for (const origin of connect) {
      const ok = HTTPS_ORIGIN.test(origin) || (allowLoopback && LOOPBACK_ORIGIN.test(origin));
      if (!ok) problems.push(`index.html: connect-src ${origin} is not an https origin${LOOPBACK_ORIGIN.test(origin) ? ' (a local test build)' : ''}`);
    }
    const all = Object.values(csp).flat().join(' ');
    if (/unsafe-inline|unsafe-eval|(^|\s)\*(\s|$)/.test(all)) problems.push('index.html: the CSP allows inline code or any host');
  }
  if (!/<meta name="robots" content="noindex"/.test(html)) problems.push('index.html: no robots noindex meta');
  for (const f of files.filter((x) => TEXT_TYPES.test(x))) {
    const text = (await readFile(path.join(dir, f), 'utf8')).normalize('NFC');
    for (const p of SECRET_PATTERNS) if (p.test(text)) problems.push(`${f}: looks secret (${p})`);
    // the owner's rule: the earlier name never reaches a customer
    if (/xofa/i.test(text)) problems.push(`${f}: holds the earlier name`);
    // a screen's script is loaded only when the screen is opened, so a missing one shows in no page load: every
    // script and style sheet a file names must be in the folder (a path that leaves the folder never is)
    if (/\.(html|js|css)$/.test(f)) {
      const missing = new Set();
      for (const [, ref] of text.matchAll(LOADS)) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), ref));
        if (!files.includes(target)) missing.add(ref);
      }
      for (const ref of missing) problems.push(`${f}: loads ${ref}, which is not in the folder`);
    }
  }
  return problems;
}

/**
 * Checks the prebuilt page and copies it into <dist>/dat-mon/ untouched. Answers the number of files shipped (0: no
 * page to ship, which is the take-down: prebuilt/dat-mon/ is absent or empty). Throws with every problem when the
 * page may not be shipped, and when the folder holds files but no index.html: a damaged page must not look like one
 * taken down on purpose.
 */
export async function shipDatMon(dist, env = process.env) {
  const source = path.resolve(env.DAT_MON_DIR || DAT_MON_SOURCE);
  const present = await stat(path.join(source, 'index.html')).then((s) => s.isFile(), () => false);
  if (!present) {
    if (env.DAT_MON_DIR) throw new Error(`DAT_MON_DIR names ${source}, which holds no index.html`);
    const left = await filesOf(source).catch(() => []);
    if (left.length) {
      const where = path.relative(root, source).split(path.sep).join('/');
      throw new Error(
        `${where}/ holds ${left.length} ${left.length === 1 ? 'file' : 'files'} but no index.html, so it is not an ordering page: restore the whole folder (from git, or build it again in the brand repository), or delete the folder to take the ordering page down`,
      );
    }
    return 0;
  }
  const problems = await datMonProblems(source, { allowLoopback: env.DAT_MON_ALLOW_LOOPBACK === '1' });
  if (problems.length) throw new Error(`the ordering page (${path.relative(root, source) || source}) cannot be shipped:\n - ${problems.join('\n - ')}`);
  await cp(source, path.join(dist, DAT_MON_FOLDER), { recursive: true });
  return (await filesOf(source)).length;
}
