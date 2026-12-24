// Collects the licences of everything that ends up inside the app. Called by electron-builder before it packs.
import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['react', 'react-dom', 'music-metadata'];
export function notices(project = process.cwd()) {
  const seen = new Map();
  const visit = (name, from) => {
    let dir = null; for (let d = from; ; d = path.dirname(d)) { const p = path.join(d, 'node_modules', name); if (fs.existsSync(path.join(p, 'package.json'))) { dir = p; break; } if (d === path.dirname(d)) break; }
    if (!dir || seen.has(dir)) return;
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')), file = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f));
    const home = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? pkg.homepage ?? '', author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name ?? '';
    seen.set(dir, `${pkg.name} ${pkg.version} — ${pkg.license ?? 'see its project'}\n${home}\n\n${file ? fs.readFileSync(path.join(dir, file), 'utf8').trim() : `${author ? `Copyright (c) ${author}. ` : ''}Published under the ${pkg.license} licence.`}`);
    for (const n of Object.keys(pkg.dependencies ?? {})) if (!n.startsWith('@types/')) visit(n, dir);
  };
  for (const n of ROOTS) visit(n, project);
  return [...seen.values()].sort((a, b) => a.localeCompare(b)).join(`\n\n${'-'.repeat(96)}\n\n`) + '\n';
}
export default async function beforePack(context) {
  const project = context.packager.projectDir, dir = path.join(project, 'dist-electron');
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'THIRD-PARTY.txt'), notices(project));
}
