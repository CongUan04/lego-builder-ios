import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const wwwDir = path.join(rootDir, 'www');
const assetsDir = path.join(wwwDir, 'assets');

fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(assetsDir, { recursive: true });

fs.copyFileSync(path.join(srcDir, 'index.html'), path.join(wwwDir, 'index.html'));

await esbuild.build({
  entryPoints: [path.join(srcDir, 'app.js')],
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'iife',
  target: ['ios14', 'safari14'],
  outfile: path.join(assetsDir, 'app.js')
});

console.log('Built www/assets/app.js and www/index.html successfully.');
