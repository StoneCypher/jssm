/*******
 *
 *  Guard for StoneCypher/jssm#1010: in v6 the visualizer moved out of jssm
 *  into the separate `jssm-viz` package, and the `jssm/viz` subpath export
 *  was removed from jssm's `package.json#exports`.  Any build config that
 *  still externalizes the viz surface as `jssm/viz` emits a bundle whose
 *  import can no longer resolve against a consumer's install.
 *
 *  Two checks:
 *
 *   1. the embedded wc configs that externalize the viz surface
 *      (`rollup.config.wc.viz.es6.js`, `rollup.config.wc.widgets.es6.js`)
 *      resolve the WC sources' `'../jssm_viz.js'` import to the external
 *      package id `jssm-viz` — the same id `rollup.config.pkg_viz.js` emits;
 *      and
 *
 *   2. no `rollup.config*.js` at the repo root mentions a `'jssm/viz'`
 *      module id in code (comments, which may narrate the old path, are
 *      stripped first).
 *
 *  Checks 1 and 2 read the configs' own resolveId plugins and source, so
 *  they run without a build.  Two further checks confirm the id is real:
 *  `jssm-viz` resolves from the repo root (the workspace install), and the
 *  `viz_sizing.html` e2e import map covers every bare import the built
 *  `dist/wc/viz.js` makes (skipped before a build).
 *
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createRequire }                         from 'node:module';
import { resolve }                               from 'node:path';
import { pathToFileURL }                         from 'node:url';

const root = resolve(__dirname, '../../..');

type ResolveResult = { id: string, external?: boolean } | string | null | undefined | false;
type Plugin        = { name?: string, resolveId?: (source: string, importer?: string) => ResolveResult };
type RollupConfig  = { input: string, plugins?: Plugin[] };

/**
 *  Load a root rollup config's default export as an array of configs.
 *
 *  @param file - config filename relative to the repo root
 *  @returns the config array
 */
async function load_config(file: string): Promise<RollupConfig[]> {
  const mod = await import(pathToFileURL(resolve(root, file)).href);
  const cfg = mod.default as RollupConfig | RollupConfig[];
  return Array.isArray(cfg) ? cfg : [cfg];
}

/**
 *  Ask one config's plugins, in order, how they resolve `source`; returns the
 *  first non-null answer, as rollup itself would.
 *
 *  @param cfg    - one rollup config entry
 *  @param source - the import specifier as written in the input module
 *  @returns the first plugin resolution, or null when none claims it
 */
function resolve_with(cfg: RollupConfig, source: string): ResolveResult {
  for (const plugin of cfg.plugins ?? []) {
    if (typeof plugin.resolveId !== 'function') { continue; }
    const r = plugin.resolveId(source, resolve(root, cfg.input));
    if (r) { return r; }
  }
  return null;
}

/** Configs whose class builds import the viz surface from `'../jssm_viz.js'`. */
const VIZ_CONSUMING_CONFIGS: Array<[string, string]> = [
  ['rollup.config.wc.viz.es6.js',     'dist/es6/wc/fsl_viz_wc.js'],
  ['rollup.config.wc.widgets.es6.js', 'dist/es6/wc/widgets.js'],
];

describe('embedded wc configs externalize the viz surface as jssm-viz (#1010)', () => {

  for (const [file, input] of VIZ_CONSUMING_CONFIGS) {

    it(`${file} resolves '../jssm_viz.js' to the external package id 'jssm-viz'`, async () => {
      const cfg = (await load_config(file)).find(c => c.input === input);
      expect(cfg, `${file} has no config for ${input}`).toBeDefined();
      expect(resolve_with(cfg!, '../jssm_viz.js')).toEqual({ id: 'jssm-viz', external: true });
    });

  }

  it('rollup.config.pkg_viz.js agrees on the same id', async () => {
    const cfgs = await load_config('rollup.config.pkg_viz.js');
    const hits = cfgs
      .map(c => resolve_with(c, '../jssm_viz.js'))
      .filter(r => r && typeof r === 'object' && r.external);
    expect(hits.length).toBeGreaterThan(0);
    for (const r of hits) { expect(r).toEqual({ id: 'jssm-viz', external: true }); }
  });

});

describe('no build config references the removed jssm/viz subpath (#1010)', () => {

  const configs = readdirSync(root).filter(f => /^rollup\.config.*\.js$/.test(f));

  it('finds the root rollup configs', () => {
    expect(configs).toContain('rollup.config.wc.viz.es6.js');
    expect(configs).toContain('rollup.config.wc.widgets.es6.js');
  });

  for (const file of configs) {
    it(`${file} has no 'jssm/viz' module id in code`, () => {
      const code = readFileSync(resolve(root, file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      expect(code).not.toMatch(/['"`]jssm\/viz['"`]/);
    });
  }

});


describe('the jssm-viz id resolves for consumers of the embedded bundles (#1010)', () => {

  const installed = existsSync(resolve(root, 'node_modules', 'jssm-viz'));

  it.skipIf(!installed)('jssm-viz resolves from the repo root (workspace install)', () => {
    const req = createRequire(resolve(root, 'package.json'));
    expect(req.resolve('jssm-viz')).toMatch(/jssm-viz[\\/]dist[\\/]jssm_viz\.cjs$/);
  });

  const viz_bundle = resolve(root, 'dist/wc/viz.js');

  it.skipIf(!existsSync(viz_bundle))('viz_sizing.html import map covers every bare import of dist/wc/viz.js', () => {
    const html    = readFileSync(resolve(root, 'src/ts/e2e/fixtures/viz_sizing.html'), 'utf8');
    const map_src = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
    expect(map_src, 'viz_sizing.html has no import map').not.toBeNull();
    const keys = Object.keys((JSON.parse(map_src![1]) as { imports: Record<string, string> }).imports);

    const bare = [...readFileSync(viz_bundle, 'utf8').matchAll(/^\s*import\b[^'"]*?['"]([^'"]+)['"]/gm)]
      .map(m => m[1])
      .filter(id => !id.startsWith('.') && !id.startsWith('/'));
    expect(bare).toContain('jssm-viz');

    for (const id of bare) {
      const covered = keys.includes(id) || keys.some(k => k.endsWith('/') && id.startsWith(k));
      expect(covered, `viz_sizing.html import map does not map '${id}'`).toBe(true);
    }
  });

});
