// What a release looks like on GitHub. Pages are read from github.com itself: the API's 60 requests an hour run out on shared networks.
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
export const RELEASES = 'https://github.com/ooooooomygosh/Flow-Cabin/releases';
const UA = { 'User-Agent': 'FlowCabin-Updater' };

export function parseVersion(v: string): { n: number[]; pre: string } | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(v.trim()); return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ?? '' } : null;
}
/** Above zero when a is newer. A pre-release comes before its release. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a), y = parseVersion(b); if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] - y.n[i];
  return x.pre === y.pre ? 0 : !x.pre ? 1 : !y.pre ? -1 : x.pre > y.pre ? 1 : -1;
}

// These names are a promise: version 3 looks for exactly them.
export const macZip = (version: string, arch: string): string => `FlowCabin-${version}-mac-${arch === 'arm64' ? 'arm64' : 'x64'}.zip`;
export const winSetup = (version: string): string => `FlowCabin-${version}-x64-setup.exe`;

export interface UpdateFile { url: string; sha512: string; size: number }
/** latest-mac.yml and latest.yml as electron-builder writes them: flat scalars and one list of files. */
export function parseUpdateInfo(text: string): { version: string; files: UpdateFile[] } {
  const bare = (v: string) => v.trim().replace(/^'(.*)'$/, '$1').replace(/^"(.*)"$/, '$1');
  const info = { version: '', files: [] as UpdateFile[] }; let file: UpdateFile | null = null;
  for (const line of text.split(/\r?\n/)) {
    let m: RegExpExecArray | null;
    if ((m = /^version:\s*(\S+)\s*$/.exec(line))) { info.version = bare(m[1]); file = null; }
    else if ((m = /^\s*-\s+url:\s*(.+)$/.exec(line))) info.files.push((file = { url: bare(m[1]), sha512: '', size: 0 }));
    else if (file && (m = /^\s+(sha512|size):\s*(\S+)\s*$/.exec(line))) { if (m[1] === 'size') file.size = Number(bare(m[2])) || 0; else file.sha512 = bare(m[2]); }
    else if (/^\S/.test(line)) file = null;
  }
  return info;
}

const entities = (t: string) => t.replace(/&(lt|gt|quot|apos|#39|#x27|#\d+|amp);/g, (_, n: string) => ({ lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#x27': "'", amp: '&' })[n] ?? String.fromCodePoint(Number(n.slice(1)) || 32));
/** The notes of one release from the Atom feed, as plain lines. */
export function notesFromFeed(xml: string, tag: string): string {
  for (const entry of xml.split(/<entry\b/).slice(1)) {
    if (!(/<link\b[^>]*\bhref="([^"]+)"/.exec(entry)?.[1] ?? '').endsWith(`/releases/tag/${tag}`)) continue;
    const html = entities(/<content\b[^>]*>([\s\S]*?)<\/content>/.exec(entry)?.[1] ?? '').replace(/<table[\s\S]*?<\/table>/gi, '').replace(/<hr\s*\/?>[\s\S]*$/i, '');
    return entities(html.replace(/<br\s*\/?>|<\/(p|li|h[1-6]|pre)>/gi, '\n').replace(/<li\b[^>]*>/gi, '- ').replace(/<[^>]+>/g, '')).replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 4000);
  }
  return '';
}

export const httpError = (status: number): Error => Object.assign(new Error(`HTTP ${status}`), { status });
const page = (fetch: Fetch, url: string, accept: string) => fetch(url, { headers: { ...UA, Accept: accept }, signal: AbortSignal.timeout(15_000) });

/** The package cannot be trusted: nothing of it is kept. */
export const wrong = (): Error => new Error('更新包不对，没有装，可以去项目主页自己下载');

export interface Release { version: string; tag: string; file: UpdateFile; url: string; notes: string }
/** The newest release with the file for this machine, or only its version when `name` has nothing to look for. */
export async function latestRelease(fetch: Fetch, feed: string, name: (version: string) => string): Promise<Release> {
  const res = await page(fetch, `${RELEASES}/latest`, 'application/json'); if (!res.ok) throw httpError(res.status);
  let tag = ''; try { tag = String((await res.json() as { tag_name?: string }).tag_name ?? ''); } catch { tag = decodeURIComponent(/\/releases\/tag\/([^/?#]+)$/.exec(res.url)?.[1] ?? ''); }
  const version = tag.replace(/^v/, ''); if (!parseVersion(version)) throw new Error('没有读到新版本，过一会儿再看');
  const base = `${RELEASES}/download/${encodeURIComponent(tag)}/`;
  const yml = await page(fetch, base + feed, '*/*'); if (!yml.ok) throw httpError(yml.status);
  const info = parseUpdateInfo(await yml.text()), want = name(version), file = info.files.find((f) => f.url === want);
  if (info.version !== version) throw httpError(404);
  if (!file || !/^[A-Za-z0-9+/]{86}==$/.test(file.sha512)) throw httpError(404);
  // Notes are a courtesy: without them the update still works.
  const notes = await page(fetch, `${RELEASES}.atom`, 'application/atom+xml').then(async (r) => (r.ok ? notesFromFeed(await r.text(), tag) : ''), () => '');
  return { version, tag, file, url: base + encodeURIComponent(file.url), notes };
}
