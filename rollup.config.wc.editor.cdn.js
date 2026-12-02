import nodeResolve from '@rollup/plugin-node-resolve';
import commonjs    from '@rollup/plugin-commonjs';
import replace     from '@rollup/plugin-replace';

// Self-contained, self-registering CDN build of <fsl-editor>: one
// <script type="module" src=".../cdn/editor.js"> and the tag works, with no
// import map.  Unlike the bundler-friendly rollup.config.wc.editor.es6.js,
// nothing is external here — Lit, the CodeMirror 6 / Lezer peer set, jssm core
// (the language service) and the FSL CodeMirror grammar are all inlined.  This
// mirrors rollup.config.wc.instance.cdn.js; the editor has no bulky optional
// engine (unlike viz's @viz-js/viz WASM), so there is nothing to keep out.
//
// Browser conditions, deliberately.  Lit's package exports carry a `node`
// condition that selects its SSR builds (which import @lit-labs/ssr-dom-shim);
// a Node-flavored resolve would bake those into a file that only ever runs in
// a browser.  `browser: true` plus an explicit `exportConditions: ['browser']`
// pins the browser builds.  cdn_bundles.spec.ts asserts the shim is absent.
//
// The inlined CodeMirror is whatever the ROOT package.json's devDependencies
// install — `@codemirror/view` is pinned exactly there.  jssm-viz's peer range
// (`>=6 <6.43.3 || >6.43.4`) keeps npm consumers off the two view releases that
// corrupt the editor's tiles, but a CDN user gets no peer resolution at all:
// they get the pinned copy baked into this file.  So that pin must stay outside
// the excluded releases; cdn_bundles.spec.ts asserts it (and the installed
// copy) satisfies the peer range.
const config = [{

  input: 'dist/es6/wc/fsl_editor_wc.define.js',

  output: {
    file    : 'dist/cdn/editor.js',
    format  : 'es',
    name    : 'fsl_editor_wc_cdn',
    inlineDynamicImports: true,
  },

  external : [],

  plugins : [
    nodeResolve({
      mainFields       : ['module', 'main'],
      browser          : true,
      exportConditions : ['browser'],
      extensions       : ['.js', '.json'],
      preferBuiltins   : false
    }),
    commonjs(),
    replace({
      preventAssignment      : true,
      'process.env.NODE_ENV' : JSON.stringify('production')
    })
  ]
}];

export default config;
