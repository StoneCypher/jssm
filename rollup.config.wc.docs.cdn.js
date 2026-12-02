import nodeResolve from '@rollup/plugin-node-resolve';
import commonjs    from '@rollup/plugin-commonjs';
import replace     from '@rollup/plugin-replace';

// Self-contained, self-registering CDN build of <fsl-docs>.  fsl-docs imports
// no jssm core (see rollup.config.wc.docs.es6.js) — only Lit, its markdown
// renderer, its tokens and the generated curriculum content — so inlining Lit
// is all it takes for one <script type="module"> to register the tag with no
// import map.
//
// Browser conditions, deliberately: Lit's `node` export condition selects its
// SSR builds — see rollup.config.wc.editor.cdn.js.
const config = [{

  input: 'dist/es6/wc/fsl_docs_wc.define.js',

  output: {
    file    : 'dist/cdn/docs.js',
    format  : 'es',
    name    : 'fsl_docs_wc_cdn',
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
