const fs = require('fs');
const path = require('path');

const API_KEY = process.env.NEKOWEB_API_KEY;
const API = 'https://nekoweb.org/api';
const BUILD_DIR = './_site';
const DEPLOY_PATH = '/anight.blog';
const DELAY = 500;
const PROTECTED = new Set(['elements.css', 'not_found.html', 'cursor.png', '_file_states']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function req(method, url, { body, form } = {}) {
  const headers = { Authorization: API_KEY };
  if (body) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    let res;
    try {
      res = await fetch(url, { method, headers, body: form || body });
    } catch (e) { lastErr = e; await sleep(attempt * 1000); continue; }
    if (res.ok) return res;
    if (res.status === 429 || res.status >= 500 || res.status === 408) {
      let wait = attempt * 1000;
      const reset = res.headers.get('ratelimit-reset');
      if (res.status === 429 && reset) {
        const ms = parseInt(reset, 10);
        if (ms > Date.now()) wait = Math.min(ms - Date.now(), 60000);
      }
      await sleep(wait);
      continue;
    }
    return res;
  }
  throw lastErr || new Error(`Request failed: ${method} ${url}`);
}

async function ensureFolder(p) {
  const res = await req('POST', `${API}/files/create`, {
    body: new URLSearchParams({ isFolder: 'true', pathname: p }).toString(),
  });
  const txt = await res.text().catch(() => '');
  if (res.ok) return true;
  if (res.status === 400 && txt.includes('already exists')) return false;
  throw new Error(`create ${p} failed (${res.status}): ${txt}`);
}

async function uploadFile(localPath, serverPath) {
  const dir = path.posix.dirname(serverPath);
  const name = path.posix.basename(serverPath);
  const form = new FormData();
  form.append('pathname', dir);
  form.append('files', new Blob([fs.readFileSync(localPath)], { type: 'application/octet-stream' }), name);
  const res = await req('POST', `${API}/files/upload`, { form });
  if (!res.ok) throw new Error(`upload ${serverPath} failed (${res.status}): ${await res.text().catch(()=> '')}`);
}

async function deletePath(p) {
  const res = await req('POST', `${API}/files/delete`, {
    body: new URLSearchParams({ pathname: p }).toString(),
  });
  const txt = await res.text().catch(() => '');
  if (res.ok) return true;
  if (res.status === 400 && txt.includes('does not exist')) return false;
  throw new Error(`delete ${p} failed (${res.status}): ${txt}`);
}

async function readFolder(p) {
  const res = await req('GET', `${API}/files/readfolder?pathname=${encodeURIComponent(p)}`);
  if (!res.ok) return [];
  try { return await res.json(); } catch { return []; }
}

async function walkRemote(dir) {
  const out = [];
  for (const item of await readFolder(dir)) {
    const name = item && item.name;
    if (!name) continue;
    const full = dir.replace(/\/$/, '') + '/' + name;
    const isDir = !!item.dir;
    out.push({ path: full, dir: isDir });
    if (isDir) out.push(...(await walkRemote(full)));
  }
  return out;
}

function walkLocal(dir, base) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.posix.join(base, entry.name);
    if (entry.isDirectory()) { files.push(...walkLocal(abs, rel)); }
    else files.push({ local: abs, server: rel });
  }
  return files;
}

async function run() {
  if (!API_KEY) throw new Error('NEKOWEB_API_KEY is empty');

  const localFiles = walkLocal(BUILD_DIR, DEPLOY_PATH);
  const expectedFiles = new Set(localFiles.map((f) => f.server));
  
  // FIX: This now correctly adds ALL parent folders (like /posts, /posts/2026, etc.)
  const expectedDirs = new Set([DEPLOY_PATH]);
  for (const f of localFiles) {
    let current = path.posix.dirname(f.server);
    while (current !== DEPLOY_PATH && current !== '/' && current !== '.') {
      expectedDirs.add(current);
      current = path.posix.dirname(current);
    }
  }
  
  const sortedDirs = [...expectedDirs].sort((a, b) => a.length - b.length);

  console.log(`📦 ${localFiles.length} files, ${sortedDirs.length} folders to deploy.`);

  for (const d of sortedDirs) { await ensureFolder(d); await sleep(DELAY); }

  let uploaded = 0, failed = 0;
  for (const f of localFiles) {
    try { await uploadFile(f.local, f.server); uploaded++; }
    catch (e) { failed++; console.error('❌', e.message); }
    await sleep(DELAY);
  }
  console.log(`✅ Uploaded ${uploaded}, ❌ failed ${failed}.`);

  if (failed > 0) throw new Error(`${failed} upload(s) failed — skipping prune to protect the site.`);

  const remote = await walkRemote(DEPLOY_PATH);
  let pruned = 0;
  for (const r of remote) {
    const base = path.posix.basename(r.path);
    if (PROTECTED.has(base)) continue;
    if (r.dir) { if (expectedDirs.has(r.path)) continue; }
    else { if (expectedFiles.has(r.path)) continue; }
    try { await deletePath(r.path); pruned++; console.log('🗑️ pruned', r.path); }
    catch (e) { console.error('⚠️ prune failed', r.path, e.message); }
    await sleep(DELAY);
  }
  console.log(`🧹 Pruned ${pruned} stale entries. Done.`);
}

run().catch((e) => { console.error('FATAL:', e.message); process.exit(1); });