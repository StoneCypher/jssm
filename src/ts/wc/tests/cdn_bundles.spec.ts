/**
 * @vitest-environment node
 */

/*******
 *
 *  Shape guards for the self-contained CDN bundles (fsl#1991): `cdn/editor.js`,
 *  `cdn/widgets.js` and `cdn/docs.js`, alongside the older `cdn/viz.js` and
 *  `cdn/instance.js`.  Each must load from a lone
 *  `<script type="module" src="…/cdn/<name>.js">` with no import map, so:
 *
 *   - its only remaining module specifiers are the documented exceptions
 *     (`@viz-js/viz`, reached through jssm_viz's lazy engine import), found by
 *     parsing the file with rollup's own parser rather than by regex, so prose
 *     inside the inlined curriculum / doc strings cannot fool it;
 *   - it registers its tag(s) on load;
 *   - it carries Lit's BROWSER build.  Lit's package exports select its SSR
 *     build under the `node` condition; that build imports
 *     `@lit-labs/ssr-dom-shim`, whose `Illegal constructor` literal survives
 *     minification and appears in no browser build.  The bundler must resolve
 *     with browser conditions (see rollup.config.wc.editor.cdn.js).
 *
 *  Both copies are checked: the published `packages/jssm-viz/dist/cdn/*` and
 *  its root `dist/cdn/*` twin (the root `jssm` package ships no cdn files; the
 *  twin is the copy the build graph and these specs consume).  The editor,
 *  widgets and docs bundles are also loaded for real under jsdom in
 *  `cdn_bundles_load.spec.ts`.
 *
 *  On the v6 line dist/** only changes in build(release) commits, so those
 *  three bundles are absent from the tree until a release build commits them.
 *  Their checks skip while a file is absent (same self-skip precedent as
 *  `package_bundle_boundaries.spec.ts`) and run once a build produces it.
 *
 */

import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve }                            from 'node:path';
import { createRequire }                      from 'node:module';
import { parseAst }                           from 'rollup/parseAst';

const require_cjs = createRequire(import.meta.url);
const semver      = require_cjs('semver') as { satisfies(version: string, range: string): boolean };

const root = resolve(__dirname, '../../../..');



/**
 * Every module specifier a bundle still reaches: static imports, re-exports
 * with a source, and dynamic `import()` calls (a non-literal dynamic import is
 * reported as `<dynamic>`).  Parses the file as an ES module, so text inside
 * string or template literals never counts.
 *
 * @param src - the bundle's source text
 * @returns the reached specifiers, deduplicated and sorted
 *
 * @example
 * module_specifiers('import{a}from"lit";import("@viz-js/viz")'); // => ['@viz-js/viz', 'lit']
 */
function module_specifiers(src: string): string[] {

  const out = new Set<string>();

  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') { return; }
    if (Array.isArray(node)) { for (const child of node) { walk(child); } return; }
    const n = node as { type?: unknown, source?: { type: string, value?: unknown } | null };
    if (typeof n.type === 'string') {
      const has_source = ['ImportDeclaration', 'ExportAllDeclaration', 'ExportNamedDeclaration'].includes(n.type);
      if (has_source && n.source) { out.add(String(n.source.value)); }
      if (n.type === 'ImportExpression' && n.source) {
        out.add(n.source.type === 'Literal' ? String(n.source.value) : '<dynamic>');
      }
    }
    for (const value of Object.values(node)) { walk(value); }
  };

  walk(parseAst(src));
  return [...out].sort((a, b) => a.localeCompare(b, 'en'));

}



interface CdnBundle {
  name         : string;
  tags         : string[];
  externals    : string[];
  /** Byte ceiling for the minified (min_cdn / min_pkg_viz) file — ~1.25x its size when added. */
  budget       : number;
  /** Not yet in the tree: only a release build commits it, so the checks skip while it is absent. */
  release_only : boolean;
}

const WIDGET_TAGS = ['fsl-toolbar', 'fsl-actions', 'fsl-footer', 'fsl-help', 'fsl-history',
  'fsl-data-inspector', 'fsl-hook-log', 'fsl-simulation', 'fsl-export', 'fsl-stochastic', 'fsl-info-panel'];

//  Budgets are ~1.25x each minified file as measured when fsl#1991 added the
//  editor/widgets/docs bundles, built from current source (viz 573,616 B;
//  instance 555,105 B; editor 1,041,481 B; widgets 618,472 B; docs 82,151 B).  They assume the minify
//  stage ran, which every build profile does; an unminified file from a bare
//  `npm run make_wc_*_cdn` is ~1.4-1.8x larger and will trip them.
const CDN_BUNDLES: CdnBundle[] = [
  { name: 'viz',      tags: ['fsl-viz'],      externals: ['@viz-js/viz'], budget:   700_000, release_only: false },
  { name: 'instance', tags: ['fsl-instance'], externals: [],              budget:   700_000, release_only: false },
  { name: 'editor',   tags: ['fsl-editor'],   externals: [],              budget: 1_300_000, release_only: true  },
  { name: 'widgets',  tags: WIDGET_TAGS,      externals: ['@viz-js/viz'], budget:   750_000, release_only: true  },
  { name: 'docs',     tags: ['fsl-docs'],     externals: [],              budget:   110_000, release_only: true  },
];

const LOCATIONS = ['dist/cdn', 'packages/jssm-viz/dist/cdn'];

/** Marker of Lit's SSR dom shim — present only when the `node` condition won. */
const SSR_SHIM_MARKER = 'Illegal constructor';



describe('module_specifiers', () => {

  it('finds static, re-export and dynamic specifiers, ignoring string contents', () => {
    const src = 'import{a}from"lit";export*from"x";export{b}from"y";import"z";'
              + 'const s="import q from \'nope\'";const t=`export * from "nope2"`;'
              + 'import("@viz-js/viz");import(s);export const c=1;';
    expect(module_specifiers(src)).toEqual(['@viz-js/viz', '<dynamic>', 'lit', 'x', 'y', 'z']);
  });

});



for (const location of LOCATIONS) {

  for (const bundle of CDN_BUNDLES) {

    const rel  = `${location}/${bundle.name}.js`;
    const path = resolve(root, rel);

    describe.skipIf(bundle.release_only && !existsSync(path) && !process.env.CI)(`${rel} — self-contained CDN build`, () => {

      it('exists and is non-empty', () => {
        expect(existsSync(path)).toBe(true);
        expect(statSync(path).size).toBeGreaterThan(0);
      });

      it(`reaches no module specifier but ${JSON.stringify(bundle.externals)}`, () => {
        expect(module_specifiers(readFileSync(path, 'utf8'))).toEqual(bundle.externals);
      });

      it(`self-registers ${bundle.tags.length === 1 ? bundle.tags[0] : `all ${bundle.tags.length} widget tags`}`, () => {
        const built   = readFileSync(path, 'utf8');
        expect(built).toContain('customElements.define');
        const missing = bundle.tags.filter(tag => !new RegExp(`['"\`]${tag}['"\`]`).test(built));
        expect(missing).toEqual([]);
      });

      it('carries the Lit browser build, not the SSR build', () => {
        const built = readFileSync(path, 'utf8');
        expect(built).toContain('LitElement');
        expect(built).not.toContain(SSR_SHIM_MARKER);
        expect(built).not.toContain('@lit-labs/ssr-dom-shim');
      });

      it(`stays under its ${bundle.budget.toLocaleString('en')} B size budget`, () => {
        expect(statSync(path).size).toBeLessThan(bundle.budget);
      });

    });

  }

}



describe('cdn bundles share one artifact between the embedded and published copies', () => {

  for (const name of ['editor', 'widgets', 'docs']) {
    const both = existsSync(resolve(root, `dist/cdn/${name}.js`)) && existsSync(resolve(root, `packages/jssm-viz/dist/cdn/${name}.js`));
    it.skipIf(!both && !process.env.CI)(`dist/cdn/${name}.js matches packages/jssm-viz/dist/cdn/${name}.js`, () => {
      const embedded  = readFileSync(resolve(root, `dist/cdn/${name}.js`), 'utf8');
      const published = readFileSync(resolve(root, `packages/jssm-viz/dist/cdn/${name}.js`), 'utf8');
      expect(published).toBe(embedded);
    });
  }

});



describe('jssm-viz package.json exposes the cdn bundles', () => {

  const pkg = JSON.parse(readFileSync(resolve(root, 'packages/jssm-viz/package.json'), 'utf8'));

  for (const bundle of CDN_BUNDLES) {
    it(`maps ./cdn/${bundle.name} to ./dist/cdn/${bundle.name}.js`, () => {
      expect(pkg.exports[`./cdn/${bundle.name}`]).toBe(`./dist/cdn/${bundle.name}.js`);
    });
  }

  it('whitelists the cdn bundles as side-effectful (they self-register)', () => {
    expect(pkg.sideEffects).toContain('./dist/cdn/**');
  });

});



describe('the CodeMirror the CDN editor inlines is one jssm-viz\'s peer range allows', () => {

  //  cdn/editor.js inlines the root devDependency copy of @codemirror/view;
  //  CDN users get no peer resolution, so the peer exclusion of the
  //  tile-corrupting 6.43.3 / 6.43.4 only protects them if the pin honours it.
  const root_pkg  = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  const viz_pkg   = JSON.parse(readFileSync(resolve(root, 'packages/jssm-viz/package.json'), 'utf8'));
  const installed = JSON.parse(readFileSync(resolve(root, 'node_modules/@codemirror/view/package.json'), 'utf8')).version as string;
  const range     = viz_pkg.peerDependencies['@codemirror/view'] as string;

  it('the root pin satisfies the peer range', () => {
    expect(semver.satisfies(root_pkg.devDependencies['@codemirror/view'], range)).toBe(true);
  });

  it('the installed copy (what the bundler inlines) satisfies the peer range', () => {
    expect(semver.satisfies(installed, range)).toBe(true);
  });

  it('the peer range still excludes the two broken releases', () => {
    expect(semver.satisfies('6.43.3', range)).toBe(false);
    expect(semver.satisfies('6.43.4', range)).toBe(false);
  });

});
