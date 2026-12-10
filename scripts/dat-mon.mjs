// The web delivery ordering page at <site>/dat-mon/: a single-page app built elsewhere (the shared ordering code, with
// the brand's private settings) and committed here prebuilt in prebuilt/dat-mon/. The site's build copies the folder
// into dist/dat-mon/ byte for byte, after checking it: the folder has its own index.html with its own strict
// Content-Security-Policy (it talks only to the ordering system over https), asks not to be indexed, holds nothing
// that looks secret, never the earlier name, only the file types a built page has (and no link: only regular files
// are checked, so only regular files are copied), every script and style sheet its own files name, and no script or
// style sheet that is empty or that none of its files names. A build that fails a check stops the site's build, so
// the Pages workflow never publishes it.
// No folder (or an empty one), no page: that is how the page is taken down, and the site builds with its Zalo buttons.
// A folder that holds files but no index.html is a damaged page, not a take-down: it stops the build too.
//
// DAT_MON_DIR names another folder (tests and local runs only) and DAT_MON_ALLOW_LOOPBACK=1 lets its CSP reach a local
// stack (http://127.0.0.1 or http://localhost): a local test build, never one to publish.
import { copyFile, mkdir, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Where the prebuilt page lives in the repository, and where it is served from in the site. */
export const DAT_MON_SOURCE = path.join(root, 'prebuilt', 'dat-mon');
export const DAT_MON_FOLDER = 'dat-mon';

/** What a built page may hold: its document, scripts, styles, drawings, fonts and data. */
const FILE_TYPES = /\.(html|js|css|svg|woff2|png|webp|json|txt|ico)$/;
const TEXT_TYPES = /\.(html|js|css|svg|json|txt)$/;
/** The files a browser loads as code or styles: the ones a page's own files must name, and that must not be empty. */
const LOADED_TYPES = /\.(js|css)$/;
/**
 * The shapes of a secret, wherever one stands: private keys, JWTs, the keys and tokens of other services, a database
 * address with its password, and a key, secret, password or token written out as a value. One list for both places a
 * secret could be published from: the ordering page (checked here, at every build) and the site's own files
 * (tests/e2e/security.spec.js reads this list), so neither can fall behind the other.
 */
export const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, // a JWT
  /AKIA[0-9A-Z]{16}/,
  /AIza[0-9A-Za-z_-]{35}/,
  /sk_(live|test)_[0-9a-zA-Z]{16,}/,
  /ghp_[0-9A-Za-z]{30,}/,
  /github_pat_[0-9A-Za-z_]{30,}/,
  /xox[baprs]-[0-9A-Za-z-]{10,}/,
  /postgres(ql)?:\/\/[^\s:@/"'`]+:[^\s@/"'`]+@/i, // a database address with a password in it
  /(api[_-]?key|secret|passw(or)?d|token)\s*[:=]\s*["'][^"']{12,}["']/i,
];
/**
 * The names of the ordering system's secret keys. In the ordering page the name alone is refused, whatever follows it:
 * the page has no business with them. (The site's own sources name them, in this list and in its tests.)
 */
export const ORDERING_SECRET_NAMES = [/sb_secret_/, /service_role/, /SUPABASE_SECRET/];
/**
 * A script or style sheet named by one of the page's own files, in the ways a build writes such a name: a quoted path
 * that ends in .js or .css, with "./" or "../" in front ("./cart-screen-JMLAP31J.js", for a screen the entry script
 * loads only when it is opened) or without (a preload list's "assets/cart-screen-JMLAP31J.js"), and with or without a
 * "?query" or "#part" behind it.
 */
const NAMED = /["'`]((?:\.{1,2}\/|\/)?[\w.-]+(?:\/[\w.-]+)*\.(?:js|css))(?:[?#][^"'`\s]*)?["'`]/g;
/** A file named beside the script that asks for it, whatever its type: new URL("cart-screen-JMLAP31J.js", import.meta.url). */
const BESIDE = /new\s+URL\(\s*["'`]([^"'`]+)["'`]\s*,\s*import\.meta\.url\s*\)/g;
const HTTPS_ORIGIN = /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d{1,5})?$/;
const LOOPBACK_ORIGIN = /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/;

/** The entries of a folder, folders within it included, each with its path relative to it (forward slashes). */
async function entriesOf(dir) {
  return (await readdir(dir, { recursive: true, withFileTypes: true })).map((entry) => ({
    entry,
    name: path.relative(dir, path.join(entry.parentPath ?? entry.path, entry.name)).split(path.sep).join('/'),
  }));
}

/** Every regular file of a folder, as paths relative to it with forward slashes. A link is not a file: see linksOf(). */
export async function filesOf(dir) {
  return (await entriesOf(dir))
    .filter(({ entry }) => entry.isFile())
    .map(({ name }) => name)
    .sort();
}

/**
 * What a folder holds that is neither a regular file nor a folder: a symbolic link, a Windows junction, a socket.
 * Nothing behind a link is listed or read by the checks, and a published site would follow it (the Pages upload
 * stores what a link points to), so a built page may hold none.
 */
export async function linksOf(dir) {
  return (await entriesOf(dir))
    .filter(({ entry }) => !entry.isFile() && !entry.isDirectory())
    .map(({ name }) => name)
    .sort();
}

/**
 * Where a name found in file "from" leads, as a path from the folder (one that leaves the folder, "../x.js", is in no
 * list of its files); null when the name starts at the site's root ("/assets/x.js": the page is served under
 * dat-mon/, so that is another folder's file).
 */
function inFolder(from, ref, { fromRoot = false } = {}) {
  if (ref.startsWith('/')) return null;
  return path.posix.normalize(path.posix.join(fromRoot ? '.' : path.posix.dirname(from), ref));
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
  // only regular files are checked below and copied by shipDatMon(): anything else in the folder stops the build
  for (const f of await linksOf(dir)) problems.push(`${f}: a link or a special file, which a built page does not hold (only regular files are checked and copied)`);
  if (!files.includes('index.html')) return [...problems, 'the ordering page has no index.html'];
  for (const f of files) if (!FILE_TYPES.test(f)) problems.push(`${f}: a file type a built page does not hold`);
  /** Each script and style sheet of the folder -> the files, other than itself, that name it. */
  const namedBy = new Map(files.filter((f) => LOADED_TYPES.test(f)).map((f) => [f, new Set()]));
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
    for (const p of [...ORDERING_SECRET_NAMES, ...SECRET_PATTERNS]) if (p.test(text)) problems.push(`${f}: looks secret (${p})`);
    // the owner's rule: the earlier name never reaches a customer
    if (/xofa/i.test(text)) problems.push(`${f}: holds the earlier name`);
    // an empty script or style sheet is a damaged build: the page would open and do nothing
    if (LOADED_TYPES.test(f) && text.trim() === '') problems.push(`${f}: an empty file, where the page needs a script or a style sheet`);
    // a screen's script is loaded only when the screen is opened, so a missing one shows in no page load: every
    // script and style sheet a file names must be in the folder (a path that leaves the folder, or starts at the
    // site's root, never is)
    if (/\.(html|js|css)$/.test(f)) {
      const missing = new Set();
      const found = (target) => {
        if (target === null || !files.includes(target)) return false;
        if (target !== f) namedBy.get(target)?.add(f);
        return true;
      };
      for (const [, ref] of text.matchAll(NAMED)) {
        if (/^\.{0,2}\//.test(ref)) {
          // "./x.js", "../x.js", "/x.js": a path, read from the file that names it
          if (!found(inFolder(f, ref))) missing.add(ref);
        } else {
          // no "./" in front: a preload list names its files from the page's folder, other code from the file's
          // own. A name that leads nowhere is a missing file when it is a path ("assets/x.js"); a lone word that
          // only ends like a script ("node.js") is not a file the page loads
          const [beside, fromRoot] = [found(inFolder(f, ref)), found(inFolder(f, ref, { fromRoot: true }))];
          if (!beside && !fromRoot && ref.includes('/')) missing.add(ref);
        }
      }
      for (const [, ref] of text.matchAll(BESIDE)) {
        // an address of another site is not a file of the page; anything else must be in the folder
        if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(ref)) continue;
        if (!found(inFolder(f, ref.split(/[?#]/)[0]))) missing.add(ref);
      }
      for (const ref of missing) problems.push(`${f}: loads ${ref}, which is not in the folder`);
    }
  }
  // the other way round: a script or style sheet that no file of the page names. Either it is a stray, or this build
  // names its files in a way the check above cannot read, and then a missing one would pass unseen: stop in both cases
  for (const [f, by] of namedBy) {
    if (by.size === 0) problems.push(`${f}: no file of the page names it (a stray file, or a build whose way of naming its files this check cannot read)`);
  }
  return problems;
}

/**
 * Checks the prebuilt page and copies it into <dist>/dat-mon/ untouched: file by file from the list that was checked,
 * so nothing reaches dist/ that the checks did not read. Answers the number of files shipped (0: no page to ship,
 * which is the take-down: prebuilt/dat-mon/ is absent or empty). Throws with every problem when the page may not be
 * shipped, and when the folder holds files but no index.html: a damaged page must not look like one taken down on
 * purpose.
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
  const files = await filesOf(source);
  for (const f of files) {
    const to = path.join(dist, DAT_MON_FOLDER, f);
    await mkdir(path.dirname(to), { recursive: true });
    await copyFile(path.join(source, f), to);
  }
  return files.length;
}
