import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);
const rootDir = path.resolve(__dirname, '..');

function loadEsbuild() {
  try {
    return require('esbuild');
  } catch {
    return require(path.join(rootDir, 'client', 'node_modules', 'esbuild'));
  }
}

const esbuild = loadEsbuild();

function walkFiles(relDir) {
  const fullDir = path.join(rootDir, relDir);
  if (!fs.existsSync(fullDir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) continue;
    const relPath = path.join(relDir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(relPath));
    } else if (/\.(js|jsx|mjs|cjs)$/.test(entry.name)) {
      out.push(relPath);
    }
  }
  return out;
}

const clientFiles = walkFiles('client/src');
const serverFiles = [...walkFiles('server/src'), ...walkFiles('api')];
let errorCount = 0;

for (const rel of clientFiles) {
  const full = path.join(rootDir, rel);
  const code = fs.readFileSync(full, 'utf8');
  try {
    esbuild.transformSync(code, {
      loader: rel.endsWith('x') ? 'jsx' : 'js',
      sourcefile: full,
      jsx: 'automatic'
    });
  } catch (err) {
    console.error(`[verify-build] ESBuild transform error in ${rel}:\n${err.message}`);
    errorCount++;
  }
}

for (const rel of [...clientFiles, ...serverFiles]) {
  const full = path.join(rootDir, rel);
  const code = fs.readFileSync(full, 'utf8');
  const re = /(?:from|require\()\s*['"](\.[^'"]+)['"]/g;
  let match;
  while ((match = re.exec(code)) !== null) {
    const imp = match[1];
    if (imp.endsWith('.css') || imp.endsWith('.json') || imp.endsWith('.svg')) continue;
    const baseDir = path.dirname(full);
    const candidates = [imp, `${imp}.js`, `${imp}.jsx`, `${imp}.mjs`, `${imp}.cjs`, `${imp}/index.js`, `${imp}/index.jsx`];
    let resolved = null;
    for (const c of candidates) {
      const candidatePath = path.resolve(baseDir, c);
      if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
        resolved = candidatePath;
        break;
      }
    }
    if (!resolved) {
      console.error(`[verify-build] Unresolved relative import in ${rel}: "${imp}"`);
      errorCount++;
      continue;
    }
    const parts = path.relative(rootDir, resolved).split(path.sep);
    let cursor = rootDir;
    for (const part of parts) {
      if (!fs.readdirSync(cursor).includes(part)) {
        console.error(`[verify-build] Case-sensitive path mismatch in ${rel}: "${imp}" (disk: ${parts.join('/')})`);
        errorCount++;
        break;
      }
      cursor = path.join(cursor, part);
    }
  }
}

if (errorCount > 0) {
  console.error(`[verify-build] Failed with ${errorCount} error(s).`);
  process.exit(1);
}

console.log(`[verify-build] Verified ${clientFiles.length} client files & ${serverFiles.length} server/api files cleanly.`);
