#!/usr/bin/env node
// Fails when any workspace package.json pins @aibrains/shared-types to a
// version the npm registry does not serve. Run before any PR that bumps the pin.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const NAME = '@aibrains/shared-types';
const roots = ['.', ...['apps', 'packages'].flatMap((d) =>
  existsSync(d) ? readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(d, e.name)) : [],
)];

const pins = new Map();
for (const dir of roots) {
  const file = join(dir, 'package.json');
  if (!existsSync(file)) continue;
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
    const range = pkg[field]?.[NAME];
    if (range) pins.set(file, range);
  }
}

const served = new Set(JSON.parse(execFileSync('npm', ['view', NAME, 'versions', '--json'], { encoding: 'utf8' })));
const failures = [];
for (const [file, range] of pins) {
  const exact = range.replace(/^[\^~]/, '');
  if (!/^\d+\.\d+\.\d+$/.test(exact)) {
    failures.push(`${file}: "${range}" is not a plain x.y.z, ^x.y.z or ~x.y.z pin`);
  } else if (!served.has(exact)) {
    failures.push(`${file}: ${NAME}@${exact} is not published on npm yet`);
  }
}
if (failures.length) {
  console.error(failures.join('\n'));
  console.error('Wait for the backend publish build to finish (comment on the backend PR), then pin.');
  process.exit(1);
}
console.log(`${NAME}: ${pins.size} pin(s), all published`);
