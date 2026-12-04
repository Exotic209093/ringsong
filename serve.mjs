// Local dev server for Ringsong.
// Serves the game and lists the audio files in ./music at /music/index.json,
// so the game can load songs from the folder. Run: node serve.mjs
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const musicDir = path.join(root, 'music');
const PORT = Number(process.env.PORT) || 5173;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.wav': 'audio/wav',
  '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.webm': 'audio/webm',
};
const AUDIO = new Set(['.mp3', '.ogg', '.oga', '.wav', '.m4a', '.aac', '.flac', '.webm']);

// "Artist - Title.mp3" becomes { artist, title }; anything else uses the file name as the title.
async function listMusic() {
  let names = [];
  try { names = await fs.readdir(musicDir); } catch { return []; }
  return names
    .filter((n) => AUDIO.has(path.extname(n).toLowerCase()))
    .sort((a, b) => a.localeCompare(b))
    .map((file) => {
      const base = path.basename(file, path.extname(file));
      const i = base.indexOf(' - ');
      return i > 0
        ? { file, artist: base.slice(0, i).trim(), title: base.slice(i + 3).trim() }
        : { file, artist: '', title: base };
    });
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let p = decodeURIComponent(url.pathname);
    if (p === '/music/index.json') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(await listMusic()));
      return;
    }
    if (p === '/art/index.json') {   // painted backdrops the game may use: art/<scene>.jpg
      let names = [];
      try { names = await fs.readdir(path.join(root, 'art')); } catch {}
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(names.filter((n) => /\.(jpe?g|png|webp)$/i.test(n))));
      return;
    }
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(root, path.normalize(p));
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    const data = await fs.readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Ringsong running at http://localhost:${PORT}`);
});
