/**
 * Build orchestrator feature catalog — jssm's build DAG expressed as data.
 *
 * Each feature maps to exactly one existing npm leaf script and declares the
 * build stage(s) it runs in. The orchestrator (`run_build.cjs`) runs stages
 * **serially** and the scripts within a stage **concurrently**, so two features
 * sharing a stage index must be safe to run in parallel (no shared output file,
 * no read-vs-write race). `requires` lists upstream features whose disabling
 * should cascade-disable this one; `mandatory` features always run and cannot be
 * disabled.
 *
 * The stage numbering reflects jssm's real data dependencies AND a strict rule
 * learned from a byte-equivalence-gate failure: a script that **broadly reads
 * `src/**`** (audit, cloc) must never share a stage with one that **mutates
 * `src/**`** (clean, makever, peg, doctests, perf_chart) — else the reader globs
 * a file mid-write/delete and the build dies with ENOENT (an intermittent race).
 * So the `src`-mutating steps each get an isolated stage:
 *   0  clean                              (deletes generated src + dist — alone)
 *   1  makever, peg                       (write version.ts / fsl_parser — disjoint)
 *   2  typescript, cem, typecheck_cli     (read src, write dist/cem/—; no src writes)
 *   3  doctests                           (writes src/ts/tests/generated — isolated)
 *   4  the 9 rollup bundles + eslint + audit + typecheck_tests  (read stable dist/es6 + src/ts)
 *   5  minify + per-bundle terser         (minify rewrites fsl_parser AFTER bundles read it)
 *   6  rm_nonmin                          (removes minify's *.nonmin.js)
 *   7  vitest, changelog
 *   8  perf_chart                         (writes src/generated_docs — isolated from cloc)
 *   9  cloc, docs, site
 *  10  cookbook, fsl.tools site, size_chart
 *  11  readme                             (consumes vitest metrics + cloc report)
 *
 * @see ./build_config.cjs
 * @see ./run_build.cjs
 * @see notes/superpowers/plans/2026-06-23-build-orchestrator.md
 */

'use strict';

/**
 * The feature catalog. Keys are feature names (used in profiles/overrides);
 * values declare the npm `script`, the `stages` it occupies, whether it is
 * `mandatory` or `optional`, its `defaultEnabled` state (optional only), and
 * any `requires` upstream features.
 *
 * @type {Record<string, { script: string, stages: number[], mandatory?: boolean, optional?: boolean, defaultEnabled?: boolean, requires?: string[] }>}
 */
const FEATURES = {
  // --- Stage 0: clean (deletes generated src + dist; must run alone) ---
  clean:  { script: 'clean',  stages: [0], mandatory: true },

  // --- Stage 1: generated sources (disjoint writes under src/ts) ---
  makever: { script: 'makever', stages: [1], mandatory: true },
  peg:     { script: 'peg',     stages: [1], mandatory: true },
  // writes src/ts/wc/generated/fsl_docs_content.ts from src/help + the manifest
  make_help_content: { script: 'make_help_content', stages: [1], optional: true, defaultEnabled: true },

  // --- Stage 2: compile + source-only analyzers (read src, no src writes) ---
  typescript:    { script: 'typescript',    stages: [2], mandatory: true },
  cem:           { script: 'build:cem',      stages: [2], optional: true, defaultEnabled: true },
  typecheck_cli: { script: 'typecheck_cli',  stages: [2], optional: true, defaultEnabled: true },

  // --- Stage 3: doctests (writes src/ts/tests/generated — isolated from src readers) ---
  doctests: { script: 'make_doctests', stages: [3], optional: true, defaultEnabled: true },

  // --- Stage 4: rollup bundles (read stable dist/es6) + src-readers (src now stable) ---
  make_core:            { script: 'make_core',            stages: [4], optional: true, defaultEnabled: true },
  make_viz:             { script: 'make_viz',             stages: [4], optional: true, defaultEnabled: true },
  make_wc_viz_es6:      { script: 'make_wc_viz_es6',      stages: [4], optional: true, defaultEnabled: true },
  make_wc_viz_cdn:      { script: 'make_wc_viz_cdn',      stages: [4], optional: true, defaultEnabled: true },
  make_wc_instance_es6: { script: 'make_wc_instance_es6', stages: [4], optional: true, defaultEnabled: true },
  make_wc_instance_cdn: { script: 'make_wc_instance_cdn', stages: [4], optional: true, defaultEnabled: true },
  make_wc_editor_es6:   { script: 'make_wc_editor_es6',   stages: [4], optional: true, defaultEnabled: true },
  make_wc_editor_cdn:   { script: 'make_wc_editor_cdn',   stages: [4], optional: true, defaultEnabled: true },
  make_wc_widgets_es6:  { script: 'make_wc_widgets_es6',  stages: [4], optional: true, defaultEnabled: true },
  make_wc_widgets_cdn:  { script: 'make_wc_widgets_cdn',  stages: [4], optional: true, defaultEnabled: true },
  make_wc_docs_es6:     { script: 'make_wc_docs_es6',     stages: [4], optional: true, defaultEnabled: true },
  make_wc_docs_cdn:     { script: 'make_wc_docs_cdn',     stages: [4], optional: true, defaultEnabled: true },
  make_cm6:             { script: 'make_cm6',             stages: [4], optional: true, defaultEnabled: true },
  make_fence:           { script: 'make_fence',           stages: [4], optional: true, defaultEnabled: true },
  make_grammar:         { script: 'make_grammar',         stages: [4], optional: true, defaultEnabled: true },
  make_cli:             { script: 'make_cli',             stages: [4], optional: true, defaultEnabled: true },
  // externalized per-package bundles for the v6 workspace split — write only
  // under packages/*/dist (disjoint from every embedded bundle's outputs), so
  // they are parallel-safe beside the legacy stage-4 bundlers
  make_pkg_viz:         { script: 'make_pkg_viz',         stages: [4], optional: true, defaultEnabled: true },
  make_pkg_fence:       { script: 'make_pkg_fence',       stages: [4], optional: true, defaultEnabled: true },
  make_pkg_cli:         { script: 'make_pkg_cli',         stages: [4], optional: true, defaultEnabled: true },
  // format-compatibility packages: same dist/es6 input as make_core, re-emitted
  // as cjs / iife into their own packages.  Self-contained by necessity -- a
  // CJS or script-tag consumer cannot resolve an ESM-only core -- so they
  // externalize nothing and need no cross-package resolveId plugin.
  make_pkg_commonjs:         { script: 'make_pkg_commonjs',         stages: [4], optional: true, defaultEnabled: true },
  make_pkg_iife:        { script: 'make_pkg_iife',        stages: [4], optional: true, defaultEnabled: true },
  // the safety-property checker, shipped for the first time in v6.  jssm is a
  // type-only import here, so core is externalized and the bundle carries none
  // of it -- see rollup.config.pkg_verify.js.
  make_pkg_verify:      { script: 'make_pkg_verify',      stages: [4], optional: true, defaultEnabled: true },
  eslint:               { script: 'eslint',               stages: [4], optional: true, defaultEnabled: true },
  audit:                { script: 'audit',                stages: [4], optional: true, defaultEnabled: true },
  // stage 4, not 2: doctests write src/ts/tests/generated at stage 3, so the
  // test sources are only stable to read from stage 4 onward
  typecheck_tests:      { script: 'typecheck_tests',      stages: [4], optional: true, defaultEnabled: true },

  // --- Stage 5: minification (after bundles have read fsl_parser) ---
  minify:       { script: 'minify',       stages: [5], optional: true, defaultEnabled: true },
  min_iife:     { script: 'min_iife',     stages: [5], optional: true, defaultEnabled: true, requires: ['make_core'] },
  min_es6:      { script: 'min_es6',      stages: [5], optional: true, defaultEnabled: true, requires: ['make_core'] },
  // the jssm/compat entry (6.0): es-only twin of min_es6, from the same make_core run
  min_compat:   { script: 'min_compat',   stages: [5], optional: true, defaultEnabled: true, requires: ['make_core'] },
  min_cjs:      { script: 'min_cjs',      stages: [5], optional: true, defaultEnabled: true, requires: ['make_core'] },
  min_viz_iife: { script: 'min_viz_iife', stages: [5], optional: true, defaultEnabled: true, requires: ['make_viz'] },
  min_viz_es6:  { script: 'min_viz_es6',  stages: [5], optional: true, defaultEnabled: true, requires: ['make_viz'] },
  min_viz_cjs:  { script: 'min_viz_cjs',  stages: [5], optional: true, defaultEnabled: true, requires: ['make_viz'] },
  min_cli:      { script: 'min_cli',      stages: [5], optional: true, defaultEnabled: true, requires: ['make_cli'] },
  // in-place like min_cli (no nonmin intermediate); --module because the cdn
  // bundles are ESM.  terser's default comment filter keeps the lit @license
  // blocks the bundles carry.  One feature for all five cdn bundles, so it
  // requires all five makes: its npm script is a single terser chain over the
  // five files and fails on any missing input, so a per-bundle split would
  // need five scripts for no gain — disabling one cdn make disables min_cdn.
  min_cdn:      { script: 'min_cdn',      stages: [5], optional: true, defaultEnabled: true, requires: ['make_wc_viz_cdn', 'make_wc_instance_cdn', 'make_wc_editor_cdn', 'make_wc_widgets_cdn', 'make_wc_docs_cdn'] },
  // in-place, --module (the fence bundle is ESM).  Shipped unminified through
  // 5.163.2 at 6.5 MB — 42% of the installed package; minified it is ~2.3 MB.
  min_fence:    { script: 'min_fence',    stages: [5], optional: true, defaultEnabled: true, requires: ['make_fence'] },
  // per-package terser passes, in place like min_cli (wc bundles stay
  // unminified, matching the embedded dist/wc posture)
  min_pkg_viz:   { script: 'min_pkg_viz',   stages: [5], optional: true, defaultEnabled: true, requires: ['make_pkg_viz'] },
  min_pkg_fence: { script: 'min_pkg_fence', stages: [5], optional: true, defaultEnabled: true, requires: ['make_pkg_fence'] },
  min_pkg_cli:   { script: 'min_pkg_cli',   stages: [5], optional: true, defaultEnabled: true, requires: ['make_pkg_cli'] },
  min_pkg_commonjs:   { script: 'min_pkg_commonjs',   stages: [5], optional: true, defaultEnabled: true, requires: ['make_pkg_commonjs'] },
  min_pkg_iife:  { script: 'min_pkg_iife',  stages: [5], optional: true, defaultEnabled: true, requires: ['make_pkg_iife'] },
  // d.ts copies into packages/*/dist: single esm-flavor declaration per
  // package, copied from the rolled-up root d.ts each embedded stage-4
  // bundler already produces (which is why each requires BOTH its stage-4
  // producers: the d.ts author and the packages/*/dist dir creator)
  dts_pkg_viz:   { script: 'dts_pkg_viz',   stages: [5], optional: true, defaultEnabled: true, requires: ['make_viz',   'make_pkg_viz'] },
  dts_pkg_fence: { script: 'dts_pkg_fence', stages: [5], optional: true, defaultEnabled: true, requires: ['make_fence', 'make_pkg_fence'] },
  dts_pkg_cli:   { script: 'dts_pkg_cli',   stages: [5], optional: true, defaultEnabled: true, requires: ['make_cli',   'make_pkg_cli'] },

  // --- Stage 6: cleanup of minify's intermediate nonmin artifact ---
  rm_nonmin: { script: 'rm_nonmin', stages: [6], optional: true, defaultEnabled: true, requires: ['minify'] },

  // --- Stage 7: the two remaining src-mutators (disjoint targets: changelog
  // writes src/doc_md, perf_chart writes src/generated_docs — same disjoint-
  // mutator precedent as makever ∥ peg in stage 1) ---
  changelog:  { script: 'changelog',  stages: [7], optional: true, defaultEnabled: true },
  perf_chart: { script: 'perf_chart', stages: [7], optional: true, defaultEnabled: true },

  // --- Stage 8: src is now stable; every remaining reader runs beside vitest
  // (the longest single step) with disjoint outputs — vitest→coverage/spec|stoch|docs,
  // cloc→coverage/cloc, typedoc→docs/docs, site→docs/ (copy), teaching-surface
  // report-only.  Previously typedoc + double-cloc + site serialized AFTER
  // vitest for no data reason; this hides them behind the vitest wall. ---
  vitest:    { script: 'vitest',    stages: [8], optional: true, defaultEnabled: true,
               requires: ['make_wc_viz_es6', 'make_wc_viz_cdn', 'make_wc_instance_es6', 'make_wc_instance_cdn', 'make_wc_editor_es6', 'make_wc_editor_cdn',
                          'make_wc_widgets_es6', 'make_wc_widgets_cdn', 'make_wc_docs_es6', 'make_wc_docs_cdn',
                          // package_bundle_boundaries + cdn_bundles read packages/jssm-viz/dist
                          'make_pkg_viz', 'doctests'] },
  cloc: { script: 'cloc', stages: [8], optional: true, defaultEnabled: true },
  docs: { script: 'docs', stages: [8], optional: true, defaultEnabled: true },
  site: { script: 'site', stages: [8], optional: true, defaultEnabled: true, requires: ['min_iife'] },
  // report-only: prints teaching-surface coverage drift; never fails the build (reads cem + the es6 bundle for fences)
  check_teaching_surface: { script: 'check_teaching_surface', stages: [8], optional: true, defaultEnabled: true, requires: ['cem', 'min_es6'] },

  // --- Stage 9: doc generators that write under docs/ after site ---
  make_cookbook:  { script: 'make_cookbook',  stages: [9], optional: true, defaultEnabled: true, requires: ['site'] },
  site_fsl_tools: { script: 'site_fsl_tools', stages: [9], optional: true, defaultEnabled: true, requires: ['site'] },
  // writes docs/size_chart.html — a distinct filename from every other stage-9
  // writer, and it reads the perf_results data branch rather than src/, so it
  // neither races the src-mutators nor collides inside docs/
  size_chart:     { script: 'size_chart',     stages: [9], optional: true, defaultEnabled: true, requires: ['site'] },

  // --- Stage 10: readme (consumes vitest metrics + cloc report) ---
  readme: { script: 'readme', stages: [10], optional: true, defaultEnabled: true, requires: ['vitest', 'cloc'] },
};

/** Feature names that always run and cannot be disabled. */
const MANDATORY_FEATURE_NAMES = Object.keys(FEATURES).filter(n => FEATURES[n].mandatory);

/** Feature names that profiles/overrides may toggle. */
const OPTIONAL_FEATURE_NAMES = Object.keys(FEATURES).filter(n => FEATURES[n].optional);

module.exports = { FEATURES, MANDATORY_FEATURE_NAMES, OPTIONAL_FEATURE_NAMES };
