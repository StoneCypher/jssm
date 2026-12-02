---
id: tut-wc-editor-suite
section: tutorials
title: "Web component: the editor suite"
order: 128
teaches: [wc-editor-suite]
mentions: [wc-instance, editor-language-support]
indexTerms: [fsl-editor, fsl-help, fsl-docs, toolbar, web component suite]
---

# Web component: the editor suite

The `fsl-*` editor suite composes a full editing surface: `<fsl-editor>` (a CodeMirror FSL editor), `<fsl-toolbar>`, `<fsl-footer>`, `<fsl-help>` (a docs drawer), and `<fsl-docs>` (this very curriculum, as a component), among others.

```html
<fsl-editor fsl="a 'go' -> b;"></fsl-editor>
<fsl-help open>
  <fsl-docs></fsl-docs>
</fsl-help>
```

On a page with no build step, each part loads from one self-registering file, with no import map (only `<fsl-toolbar>`'s SVG export needs one, for the Graphviz engine — see `wc-viz`):

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/jssm-viz@6/dist/cdn/editor.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/jssm-viz@6/dist/cdn/widgets.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/jssm-viz@6/dist/cdn/docs.js"></script>
```

`<fsl-editor>` edits machines like:

```fsl {teaches: wc-editor-suite, run: true}
machine_name : "Edit me";
a 'go' -> b 'go' -> a;
```
