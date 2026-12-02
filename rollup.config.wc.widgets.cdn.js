import nodeResolve from '@rollup/plugin-node-resolve';
import commonjs    from '@rollup/plugin-commonjs';
import replace     from '@rollup/plugin-replace';

// Self-contained, self-registering CDN build of the light widget suite
// (widgets.define: fsl-toolbar, fsl-actions, fsl-footer, fsl-help,
// fsl-history, fsl-data-inspector, fsl-hook-log, fsl-simulation, fsl-export,
// fsl-stochastic, fsl-info-panel).  Lit and jssm core are inlined, so one
// <script type="module"> registers every widget with no import map.
//
// @viz-js/viz stays external, exactly as in rollup.config.wc.viz.cdn.js: the
// widgets reach jssm_viz for `machine_to_dot` (fsl-export, fsl-toolbar — a
// string builder) and for fsl-toolbar's "Export → SVG" (`machine_to_svg_string`),
// and jssm_viz loads the multi-MB WASM engine through a lazy
// `import('@viz-js/viz')`.  That dynamic import survives in the file and runs
// only when SVG export is chosen; pages that offer it add the same import map
// cdn/viz.js needs.  Without one, the rejection names the unresolved
// `@viz-js/viz` specifier in the console.
//
// Browser conditions, deliberately: Lit's `node` export condition selects its
// SSR builds — see rollup.config.wc.editor.cdn.js.
const config = [{

  input: 'dist/es6/wc/widgets.define.js',

  output: {
    file    : 'dist/cdn/widgets.js',
    format  : 'es',
    name    : 'fsl_widgets_cdn',
    inlineDynamicImports: true,
  },

  external : [
    '@viz-js/viz',
  ],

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
