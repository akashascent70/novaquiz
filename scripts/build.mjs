import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const isWin = process.platform === 'win32';
const tailwindBin = path.join(root, 'node_modules', '.bin', isWin ? 'tailwindcss.cmd' : 'tailwindcss');

console.log('1. Compiling and minifying assets/css/novaquiz.css...');
if (isWin) {
  execFileSync('cmd.exe', ['/c', tailwindBin, '-i', 'src/styles.css', '-o', 'assets/css/novaquiz.css', '--minify'], {
    cwd: root,
    stdio: 'inherit',
  });
} else {
  execFileSync(tailwindBin, ['-i', 'src/styles.css', '-o', 'assets/css/novaquiz.css', '--minify'], {
    cwd: root,
    stdio: 'inherit',
  });
}

const cssStat = fs.statSync(path.join(root, 'assets/css/novaquiz.css'));
console.log(`   Built assets/css/novaquiz.css (${cssStat.size} bytes)`);

console.log('2. Syntax-checking modular JS files...');
const jsDir = path.join(root, 'assets/js');
const jsFiles = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js'));
for (const file of jsFiles) {
  execFileSync(process.execPath, ['--check', path.join(jsDir, file)], { stdio: 'inherit' });
  console.log(`   OK: assets/js/${file}`);
}

console.log('3. Verifying required production assets...');
const requiredFiles = [
  '.nojekyll',
  'index.html',
  '404.html',
  'it-skills-quiz/index.html',
  'soft-skills-quiz/index.html',
  'sample-tailoring-quiz/index.html',
  'study-guide/index.html',
  'faq/index.html',
  'favicon.svg',
  'site.webmanifest',
  'robots.txt',
  'sitemap.xml',
  'google62d981af2d10b8a8.html',
  'assets/css/novaquiz.css',
  'assets/img/novaquiz-logo.svg',
  'assets/img/og-novaquiz.png',
];

for (const rel of requiredFiles) {
  if (!fs.existsSync(path.join(root, rel))) {
    throw new Error(`Missing required build asset: ${rel}`);
  }
}

console.log('Production build verified with 0 errors.');
