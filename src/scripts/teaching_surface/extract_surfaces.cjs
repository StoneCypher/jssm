'use strict';

/**
 * Per-surface ground-truth extractors for the teaching-surface manifest.
 *
 * Each jssm user-facing surface has a different enumerable contract; this module
 * censuses each into a flat list of "unit" ids that the manifest must partition
 * (one feature claims each unit exactly once). See
 * notes/superpowers/specs/2026-06-27-help-bar-teaching-surface.md §3.
 *
 *   language     → named PEG rules (delegated to extract_grammar_surface)
 *   api          → exported symbols of src/ts/jssm.ts (the `.` entry)
 *   viz          → exported symbols of src/ts/jssm_viz.ts
 *   editor       → exported symbols of src/ts/cm6/fsl_language.ts
 *   webcomponent → custom-element tag names from custom-elements.json (CEM)
 *   cli          → bins, subcommands, render targets, dispatcher flags/names
 *   llm-prompt   → markdown section headings of the exported system prompt
 *
 * @example
 *   const { surfaceUniverse } = require('./extract_surfaces.cjs');
 *   surfaceUniverse('editor'); // => ['DEPRECATED_KEYWORDS', 'fsl', ...]
 */

const fs   = require('fs');
const path = require('path');
const { extractGrammarSurfaceFromFile } = require('./extract_grammar_surface.cjs');

const TS   = path.join(__dirname, '..', '..', 'ts');
const ROOT = path.join(__dirname, '..', '..', '..');

const read = p => fs.readFileSync(p, 'utf8');

/** Strip `//` and block comments so export parsing ignores commented names. */
function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

/**
 * Collect the top-level exported names of a TypeScript module: `export { a, b
 * as c }`, `export type { … }`, and `export function/class/const/type/… Name`.
 * Re-export aliases (`x as y`) contribute the exported name `y`.
 */
function exportedNames(src) {
  const s = stripComments(src);
  const names = new Set();
  const block = /export\s+(?:type\s+)?\{([^}]*)\}/g;
  let m;
  while ((m = block.exec(s))) {
    for (let part of m[1].split(',')) {
      part = part.trim();
      if (!part) continue;
      const as = /(\S+)\s+as\s+(\S+)/.exec(part);
      names.add(as ? as[2] : part);
    }
  }
  const decl = /export\s+(?:async\s+)?(?:function|class|const|let|var|type|interface|enum)\s+([A-Za-z0-9_$]+)/g;
  while ((m = decl.exec(s))) names.add(m[1]);
  // namespace re-export: `export * as ns from '…'` exports the single name `ns`
  const ns = /export\s+\*\s+as\s+([A-Za-z0-9_$]+)/g;
  while ((m = ns.exec(s))) names.add(m[1]);
  return [...names];
}

/** Custom-element tag names declared in a CEM (`custom-elements.json`). */
function customElementTags(cem) {
  const tags = new Set();
  for (const mod of cem.modules || []) {
    for (const d of mod.declarations || []) if (d.tagName) tags.add(d.tagName);
    for (const e of mod.exports || []) {
      if (e.kind === 'custom-element-definition' && e.name) tags.add(e.name);
    }
  }
  // keep only valid custom-element names (hyphenated, lowercase, no underscore);
  // drops unresolved identifier refs the CEM analyzer records for define_canonical()
  return [...tags].filter(t => /^[a-z][a-z0-9]*-[a-z0-9-]+$/.test(t));
}

/**
 * The package.json files that can declare CLI bins: the root package plus every
 * workspace package. Workspace entries are read from the root `workspaces`
 * field; a plain `dir` or a single trailing `dir/*` glob is supported (the
 * only shapes this repo uses), and any other pattern throws rather than being
 * silently skipped. In v6 the CLI ships from `packages/jssm-cli`,
 * so the root package declares no `bin` at all.
 *
 * @param root repository root
 * @returns absolute package.json paths that exist
 * @throws Error on a workspaces pattern other than `dir` or `dir/*`
 */
function packageJsonFiles(root) {
  const rootPj = path.join(root, 'package.json');
  const files  = [rootPj];
  const ws     = JSON.parse(read(rootPj)).workspaces;
  const globs  = Array.isArray(ws) ? ws : ((ws && ws.packages) || []);
  for (const g of globs) {
    const dirs = [];
    if (/^[^*?[{!]+\/\*$/.test(g)) {
      const base = path.join(root, g.slice(0, -2));
      if (fs.existsSync(base)) {
        for (const e of fs.readdirSync(base, { withFileTypes: true })) {
          if (e.isDirectory()) dirs.push(path.join(base, e.name));
        }
      }
    } else if (/[*?[{!]/.test(g)) {
      throw new Error(`unsupported workspaces pattern: ${g} (only \`dir\` or \`dir/*\` are understood)`);
    } else {
      dirs.push(path.join(root, g));
    }
    for (const d of dirs) {
      const pj = path.join(d, 'package.json');
      if (fs.existsSync(pj)) files.push(pj);
    }
  }
  return files;
}

/**
 * The bin names one package declares. A string `bin` is installed under the
 * package's unscoped name, as npm does (`@scope/foo` -> `foo`).
 *
 * @param pkg parsed package.json
 */
function binNames(pkg) {
  if (typeof pkg.bin === 'string') return pkg.name ? [pkg.name.replace(/^@[^/]+\//, '')] : [];
  return Object.keys(pkg.bin || {});
}

/**
 * CLI surface: namespaced ids for bins, subcommands, render targets, flags.
 *
 * Bins come from the root and workspace package.json files (see
 * {@link packageJsonFiles}). A subcommand is a `subcommands/<name>/`
 * directory carrying a `plugin.ts` entry; sibling directories without one
 * (e.g. `interchange/`, `typegen/`) are shared libraries, not invocable verbs.
 *
 * @param root repository root (defaults to this repo)
 * @param ts   TypeScript source root holding `cli/` (defaults to `<root>/src/ts`)
 */
function cliUnits(root = ROOT, ts = path.join(root, 'src', 'ts')) {
  const out = new Set();
  for (const pj of packageJsonFiles(root)) {
    for (const b of binNames(JSON.parse(read(pj)))) out.add('bin:' + b);
  }

  const subDir = path.join(ts, 'cli', 'subcommands');
  for (const e of fs.readdirSync(subDir, { withFileTypes: true })) {
    if (e.isDirectory() && fs.existsSync(path.join(subDir, e.name, 'plugin.ts'))) out.add('sub:' + e.name);
  }
  const targetDir = path.join(subDir, 'render', 'targets');
  for (const f of fs.readdirSync(targetDir)) {
    if (f.endsWith('.ts')) out.add('target:' + path.basename(f, '.ts'));
  }
  const disp = read(path.join(ts, 'cli', 'dispatcher.ts'));
  const grab = (label, varName) => {
    const m = new RegExp(varName + '\\s*=\\s*new Set\\(\\[([^\\]]*)\\]').exec(disp);
    if (!m) return;
    for (const lit of m[1].match(/'[^']*'/g) || []) out.add(label + ':' + lit.slice(1, -1));
  };
  grab('flag', 'RESERVED_FLAGS');
  grab('name', 'RESERVED_NAMES');
  return [...out];
}

/** LLM-prompt surface: `##`/`###` section headings of the exported prompt. */
function promptUnits() {
  const src = read(path.join(TS, 'cli', 'subcommands', 'export-system-prompt', 'plugin.ts'));
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const out  = [];
  const seen = new Set();
  for (const m of src.matchAll(/^#{2,3} (.+)$/gm)) {
    const id = slug(m[1].replace(/`/g, ''));
    if (id && !seen.has(id)) { seen.add(id); out.push(id); }
  }
  return out;
}

/**
 * The de-duplicated, sorted ground-truth unit list for one surface.
 *
 * @param surface one of language|api|viz|editor|webcomponent|cli|llm-prompt
 * @throws Error on an unknown surface name
 */
function surfaceUniverse(surface) {
  let units;
  switch (surface) {
    case 'language':     units = extractGrammarSurfaceFromFile().rules; break;
    case 'api':          units = exportedNames(read(path.join(TS, 'jssm.ts'))); break;
    case 'viz':          units = exportedNames(read(path.join(TS, 'jssm_viz.ts'))); break;
    case 'editor':       units = exportedNames(read(path.join(TS, 'cm6', 'fsl_language.ts'))); break;
    case 'webcomponent': units = customElementTags(JSON.parse(read(path.join(ROOT, 'custom-elements.json')))); break;
    case 'cli':          units = cliUnits(); break;
    case 'llm-prompt':   units = promptUnits(); break;
    default: throw new Error(`unknown surface: ${surface}`);
  }
  return [...new Set(units)].sort();
}

const SURFACES = ['language', 'api', 'viz', 'editor', 'webcomponent', 'cli', 'llm-prompt'];

module.exports = { surfaceUniverse, exportedNames, cliUnits, SURFACES };

if (require.main === module) {
  const out = {};
  for (const s of SURFACES) out[s] = surfaceUniverse(s);
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}
