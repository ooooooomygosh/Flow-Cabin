// Helpers for .github/workflows/release.yml.
//   node build/release.ts merge out.yml a.yml b.yml   one latest-mac.yml from the two macOS builds
//   node build/release.ts notes 4.0.0                 the text of one release page
//   node build/release.ts guard                       prints the tag to publish, or fails
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

// ---- update info ---------------------------------------------------------------------------------------------------
// electron-builder writes flat YAML: scalars and one `files` list of flat maps. Exactly that is read, anything else is refused.
export interface UpdateInfo { version?: string; path?: string; sha512?: string; releaseDate?: string; files: Record<string, string>[]; [key: string]: unknown }
const unquote = (v: string) => (/^'.*'$/.test(v) ? v.slice(1, -1).replace(/''/g, "'") : /^".*"$/.test(v) ? String(JSON.parse(v)) : v);
const quote = (v: unknown) => (/^[\w./+=-]+$/.test(String(v)) ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

export function parseInfo(text: string): UpdateInfo {
  const info: UpdateInfo = { files: [] }; let item: Record<string, string> | null = null, list = false;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    let m = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (m) { list = m[1] === 'files' && !m[2]; item = null; if (!list) info[m[1]] = unquote(m[2]); continue; }
    m = /^\s+-\s+([A-Za-z0-9_]+):\s*(.*)$/.exec(line); if (list && m) { info.files.push((item = { [m[1]]: unquote(m[2]) })); continue; }
    m = /^\s+([A-Za-z0-9_]+):\s*(.*)$/.exec(line); if (list && item && m) { item[m[1]] = unquote(m[2]); continue; }
    throw new Error(`unexpected line in update info: ${line}`);
  }
  if (!info.version || !info.files.length) throw new Error('update info without a version or files');
  return info;
}
export function mergeInfo(infos: UpdateInfo[]): UpdateInfo {
  if (new Set(infos.map((i) => i.version)).size !== 1) throw new Error(`versions differ: ${infos.map((i) => i.version).join(', ')}`);
  const files = [...new Map(infos.flatMap((i) => i.files).map((f) => [f.url, f])).values()], x64 = infos.find((i) => !/arm64/.test(i.path ?? '')) ?? infos[0];
  for (const arch of ['arm64', 'x64']) if (!files.some((f) => f.url === `FlowCabin-${infos[0].version}-mac-${arch}.zip`)) throw new Error(`the ${arch} zip is missing or has another name`);
  return { version: infos[0].version, files, path: x64.path, sha512: x64.sha512, releaseDate: infos.map((i) => i.releaseDate ?? '').sort().at(-1) };
}
export function writeInfo(info: UpdateInfo): string {
  const lines = [`version: ${quote(info.version)}`, 'files:'];
  for (const f of info.files) Object.entries(f).forEach(([k, v], i) => lines.push(`${i ? '    ' : '  - '}${k}: ${quote(v)}`));
  for (const k of ['path', 'sha512', 'releaseDate']) if (info[k]) lines.push(`${k}: ${quote(info[k])}`);
  return `${lines.join('\n')}\n`;
}

// ---- the release page ----------------------------------------------------------------------------------------------
/** One version's section of build/RELEASE-NOTES.md with the downloads first. The app shows the same text, without the table. */
export function notesFor(markdown: string, version: string): string {
  const lines = markdown.split('\n'), start = lines.findIndex((l) => l.trim() === `## ${version}`); if (start < 0) throw new Error(`RELEASE-NOTES.md has nothing about ${version}`);
  const next = lines.findIndex((l, i) => i > start && /^## /.test(l)), body = lines.slice(start + 1, next < 0 ? undefined : next).join('\n').trim(); if (!body) throw new Error(`the notes of ${version} are empty`);
  return `| 电脑 | 下载 |\n| --- | --- |\n| Mac · Apple 芯片 | FlowCabin-${version}-mac-arm64.dmg |\n| Mac · Intel | FlowCabin-${version}-mac-x64.dmg |\n| Windows | FlowCabin-${version}-x64-setup.exe，或不用安装的 portable.exe |\n\n${body}\n`;
}

// ---- the source guard ----------------------------------------------------------------------------------------------
type Api = (method: string, endpoint: string, body?: unknown) => Promise<{ ref?: string; object?: { type?: string; sha?: string } }>;
const sha40 = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v);
const must = (ok: unknown, why: string) => { if (!ok) throw new Error(why); };
/** Only the commit that was built and tested may carry the tag. A manual run on main creates the tag, and never moves one. */
export async function guard(o: { env: Record<string, string | undefined>; version: string; head: string; api: Api }): Promise<string> {
  const { GITHUB_EVENT_NAME: event, GITHUB_REF: ref = '', GITHUB_SHA: sha, GITHUB_REPOSITORY: repo = '', DISPATCH_TAG } = o.env;
  must(sha40(sha) && o.head === sha, 'the checkout is not the tested commit');
  must(/^[\w.-]+\/[\w.-]+$/.test(repo) && !repo.split('/').some((p) => p === '.' || p === '..'), 'odd repository name');
  const tagged = ref.startsWith('refs/tags/') && (event === 'push' || event === 'workflow_dispatch'), manual = event === 'workflow_dispatch' && ref === 'refs/heads/main';
  must(tagged || manual, 'publishing needs a tag, or a manual run on main');
  const tag = manual ? DISPATCH_TAG ?? '' : ref.slice(10); must(/^v\d+\.\d+\.\d+$/.test(tag), 'a release tag looks like v4.0.0'); must(tag === `v${o.version}`, 'the tag and package.json disagree');
  if (manual) {
    const made = await o.api('POST', `repos/${repo}/git/refs`, { ref: `refs/tags/${tag}`, sha }).catch(() => { throw new Error('the tag could not be created, it may exist already'); });
    must(made.ref === `refs/tags/${tag}` && made.object?.type === 'commit' && made.object.sha === sha, 'the new tag points somewhere else');
  }
  const now = await o.api('GET', `repos/${repo}/git/ref/tags/${tag}`); must(now.ref === `refs/tags/${tag}`, 'the tag is missing');
  let at = now.object; for (let i = 0; at?.type === 'tag' && sha40(at.sha) && i < 10; i++) at = (await o.api('GET', `repos/${repo}/git/tags/${at.sha}`)).object; // annotated tags
  must(at?.type === 'commit' && at.sha === sha, 'the tag does not point at the tested commit');
  return tag;
}

if (import.meta.main) {
  const [what, ...rest] = process.argv.slice(2), root = new URL('../', import.meta.url);
  try {
    if (what === 'merge') { const [out, ...parts] = rest; if (parts.length < 2) throw new Error('usage: merge out.yml a.yml b.yml'); fs.writeFileSync(out, writeInfo(mergeInfo(parts.map((f) => parseInfo(fs.readFileSync(f, 'utf8')))))); }
    else if (what === 'notes') process.stdout.write(notesFor(fs.readFileSync(new URL('build/RELEASE-NOTES.md', root), 'utf8'), rest[0]));
    else if (what === 'guard') {
      const api: Api = async (method, endpoint, body) => JSON.parse(execFileSync('gh', ['api', '--method', method, endpoint, ...(body ? ['--input', '-'] : [])], { encoding: 'utf8', input: body ? JSON.stringify(body) : undefined, stdio: ['pipe', 'pipe', 'pipe'] })) as Awaited<ReturnType<Api>>;
      console.log(await guard({ env: process.env, version: (JSON.parse(fs.readFileSync(new URL('package.json', root), 'utf8')) as { version: string }).version, head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), api }));
    } else throw new Error('usage: merge | notes | guard');
  } catch (e) { console.error((e as Error).message.split('\n')[0]); process.exitCode = 1; } // gh's own output may hold headers
}
