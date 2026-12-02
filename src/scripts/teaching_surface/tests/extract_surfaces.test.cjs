const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { exportedNames, cliUnits } = require('../extract_surfaces.cjs');

// `export * as ns from '…'` contributes the single name `ns` (the api surface's
// `constants` unit), alongside the block and declaration forms.
const names = exportedNames(
  "export { a, b as c } from './x.js';\n" +
  "export * as constants from './jssm_constants.js';\n" +
  "export function f() {}\n" +
  "// export * as commented from './nope.js';\n"
);
assert.deepEqual([...names].sort(), ['a', 'c', 'constants', 'f']);

// cliUnits over a throwaway fixture repo.
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'teaching-surface-cli-'));
try {
  const write = (rel, text) => {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text);
  };
  write('package.json', JSON.stringify({ name: 'rootpkg', workspaces: ['packages/*', 'tools/one'] }));
  // a string bin installs under the UNSCOPED package name
  write('packages/scoped/package.json', JSON.stringify({ name: '@scope/fsl-scoped', bin: './cli.js' }));
  write('packages/mapped/package.json', JSON.stringify({ name: 'mapped', bin: { fsl: './a.js', 'fsl-x': './b.js' } }));
  write('tools/one/package.json', JSON.stringify({ name: 'one', bin: './one.js' }));
  write('src/ts/cli/dispatcher.ts', "const RESERVED_FLAGS = new Set(['--help']);\nconst RESERVED_NAMES = new Set(['help']);\n");
  write('src/ts/cli/subcommands/render/plugin.ts', '');
  write('src/ts/cli/subcommands/render/targets/svg.ts', '');
  // a subcommands/ directory with no plugin.ts is a shared library, not a verb
  write('src/ts/cli/subcommands/interchange/types.ts', '');

  const units = cliUnits(root).sort();
  assert.deepEqual(units, [
    'bin:fsl', 'bin:fsl-scoped', 'bin:fsl-x', 'bin:one',
    'flag:--help', 'name:help', 'sub:render', 'target:svg',
  ]);
  assert.ok(!units.includes('sub:interchange'), 'plugin-less subcommand dir is not a unit');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

// workspaces patterns other than `dir` / `dir/*` throw instead of being skipped
const odd = fs.mkdtempSync(path.join(os.tmpdir(), 'teaching-surface-ws-'));
try {
  fs.writeFileSync(path.join(odd, 'package.json'), JSON.stringify({ name: 'odd', workspaces: ['packages/**'] }));
  assert.throws(() => cliUnits(odd), /unsupported workspaces pattern: packages\/\*\*/);
} finally {
  fs.rmSync(odd, { recursive: true, force: true });
}

console.log('extract_surfaces OK');
