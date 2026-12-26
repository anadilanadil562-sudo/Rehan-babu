import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../frontend/public');

function readPngSize(filePath) {
  const buf = fs.readFileSync(filePath);
  // PNG signature check
  assert.deepEqual(
    buf.subarray(0, 8),
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    `${filePath} must be a valid PNG`
  );
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

test('manifest.json is valid and references existing PNG icons', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.short_name.includes('REHAN'));
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  for (const icon of manifest.icons) {
    const filePath = path.join(publicDir, icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing icon: ${icon.src}`);
    const [w, h] = icon.sizes.split('x').map(Number);
    const actual = readPngSize(filePath);
    assert.equal(actual.width, w, `${icon.src} width mismatch`);
    assert.equal(actual.height, h, `${icon.src} height mismatch`);
  }
});

test('version.json is valid semver', () => {
  const v = JSON.parse(fs.readFileSync(path.join(publicDir, 'version.json'), 'utf8'));
  assert.match(v.version, /^\d+\.\d+\.\d+$/);
});

test('sw.js never clears indexedDB/localStorage and never caches /api/', () => {
  const sw = fs.readFileSync(path.join(publicDir, 'sw.js'), 'utf8');
  assert.ok(sw.includes("url.pathname.startsWith('/api/')"), 'SW must bypass /api/ cache');
  assert.ok(sw.includes('SKIP_WAITING'), 'SW must support safe SKIP_WAITING update');
  assert.ok(!sw.includes('indexedDB.deleteDatabase'), 'SW must NEVER wipe IndexedDB');
  assert.ok(!sw.includes('localStorage.clear'), 'SW must NEVER wipe localStorage');
});

test('frontend source contains no hardcoded Gemini API keys', () => {
  const srcDir = path.resolve(__dirname, '../frontend/src');
  const walk = (dir) => {
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) results.push(...walk(full));
      else results.push(full);
    }
    return results;
  };
  for (const file of walk(srcDir)) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(!/AIza[0-9A-Za-z\-_]{20,}/.test(content), `Potential API key found in ${file}`);
    assert.ok(
      !content.includes('localStorage.setItem(\'GEMINI') && !content.includes('localStorage.setItem("GEMINI'),
      `API key must never be stored in localStorage (${file})`
    );
  }
});
