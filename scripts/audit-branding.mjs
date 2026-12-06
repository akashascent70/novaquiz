import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const brand = String.fromCharCode(78, 111, 118, 97, 81, 117, 105, 122);
const previousOrg = String.fromCharCode(82, 77, 66, 74, 83);
const patterns = [
  new RegExp(`${brand.slice(0, 4)}[\\s_-]*${brand.slice(4)}`, 'gi'),
  new RegExp(previousOrg, 'gi'),
];
const historicalMigration = `supabase/migrations/20261203000001_${brand.toLowerCase()}_schema.sql`;
const expectedMatches = new Map([
  ['assets/js/quizsthal-core.js', 6],
  ['tests/unit/quizsthal-core.test.mjs', 3],
  [historicalMigration, 3],
  ['supabase/migrations/20261206000001_quizsthal_cms_video.sql', 1],
  ['dist/assets/js/quizsthal-core.js', 6],
]);
const reasons = new Map([
  ['assets/js/quizsthal-core.js', 'Reads old browser-storage keys and sanitizes previously saved display settings for backward compatibility.'],
  ['tests/unit/quizsthal-core.test.mjs', 'Fixtures verify that existing student attempts survive the backward-compatible storage migration.'],
  [historicalMigration, 'Immutable, previously applied database migration filename and schema-history comment.'],
  ['supabase/migrations/20261206000001_quizsthal_cms_video.sql', 'One-time cleanup of old branding in existing persisted settings; does not rename records or schema identifiers.'],
  ['dist/assets/js/quizsthal-core.js', 'Generated copy of the browser-storage compatibility code; identifiers are not rendered as page content.'],
]);

const files = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
}

walk(root);

const findings = [];
const counts = new Map();
for (const fullPath of files) {
  const relPath = path.relative(root, fullPath).split(path.sep).join('/');
  const pathMatches = patterns.flatMap((pattern) => {
    pattern.lastIndex = 0;
    return Array.from(relPath.matchAll(pattern));
  });
  if (pathMatches.length) {
    findings.push({
      relPath,
      line: 'path',
      text: relPath,
      count: pathMatches.length,
      reason: reasons.get(relPath) || 'Unexpected file path reference.',
    });
    counts.set(relPath, (counts.get(relPath) || 0) + pathMatches.length);
  }

  const bytes = fs.readFileSync(fullPath);
  if (bytes.includes(0)) continue;
  const content = bytes.toString('utf8');
  const lines = content.split(/\r?\n/);
  lines.forEach((text, index) => {
    let count = 0;
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      count += Array.from(text.matchAll(pattern)).length;
    }
    if (count) {
      findings.push({
        relPath,
        line: index + 1,
        text: text.trim(),
        count,
        reason: reasons.get(relPath) || 'Unexpected file content reference.',
      });
      counts.set(relPath, (counts.get(relPath) || 0) + count);
    }
  });
}

console.log(`Branding audit inspected ${files.length} files (excluding only .git/ and node_modules/).`);
if (!findings.length) {
  console.log('No outdated brand references found.');
} else {
  console.log('All detected references, including explicitly preserved historical/compatibility matches:');
  for (const finding of findings) {
    console.log(`  ${finding.relPath}:${finding.line} (${finding.count}) ${finding.text}\n    Reason: ${finding.reason}`);
  }
}

const unexpected = [];
for (const [relPath, count] of counts) {
  if (expectedMatches.get(relPath) !== count) {
    unexpected.push(`${relPath}: found ${count}, expected ${expectedMatches.get(relPath) ?? 0}`);
  }
}
for (const [relPath, count] of expectedMatches) {
  if ((counts.get(relPath) || 0) !== count) {
    unexpected.push(`${relPath}: found ${counts.get(relPath) || 0}, expected ${count}`);
  }
}

if (unexpected.length) {
  console.error('Branding audit FAILED: unexpected or changed matches:\n' + unexpected.map((item) => ` - ${item}`).join('\n'));
  process.exitCode = 1;
} else if (findings.length) {
  console.log('All matches are confined to the exact, documented historical/compatibility locations above; no other references were found.');
} else {
  console.log('Branding audit PASSED.');
}
