// @vitest-environment jsdom

/*******
 *
 *  Loads the built CDN bundles added by fsl#1991 for real — the same thing a
 *  page's lone `<script type="module" src="…/cdn/<name>.js">` does — and checks
 *  that the import alone registers every tag the bundle promises.  For the
 *  editor it also upgrades an element and checks that CodeMirror mounts, i.e.
 *  the inlined Lit, CodeMirror and jssm language service all made it into the
 *  file and run.
 *
 *  Each bundle is imported through a file URL so nothing in this repo's source
 *  graph (or node_modules) can stand in for what the file itself carries.
 *
 *  On the v6 line dist/** only changes in build(release) commits, so these
 *  bundles are absent from the tree until a release build commits them; each
 *  block skips while its file is absent (see cdn_bundles.spec.ts).
 *
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync }                      from 'node:fs';
import { resolve }                         from 'node:path';
import { pathToFileURL }                   from 'node:url';

interface LoadedEditor extends HTMLElement {
  fsl            : string;
  updateComplete : Promise<boolean>;
  view           : { state: { doc: { toString(): string } } } | null;
}

const WIDGET_TAGS = ['fsl-toolbar', 'fsl-actions', 'fsl-footer', 'fsl-help', 'fsl-history',
  'fsl-data-inspector', 'fsl-hook-log', 'fsl-simulation', 'fsl-export', 'fsl-stochastic', 'fsl-info-panel'];

const BUNDLES: { name: string, tags: string[] }[] = [
  { name: 'editor',  tags: ['fsl-editor'] },
  { name: 'widgets', tags: WIDGET_TAGS },
  { name: 'docs',    tags: ['fsl-docs'] },
];

/** Absolute path of a root `dist/cdn` bundle. */
const cdn_path = (name: string): string => resolve(__dirname, `../../../../dist/cdn/${name}.js`);

for (const bundle of BUNDLES) {

  describe.skipIf(!existsSync(cdn_path(bundle.name)) && !process.env.CI)(`dist/cdn/${bundle.name}.js — loaded as a page would load it`, () => {

    const registered_before_import = new Map<string, unknown>();

    beforeAll(async () => {
      for (const tag of bundle.tags) { registered_before_import.set(tag, customElements.get(tag)); }
      await import(/* @vite-ignore */ pathToFileURL(cdn_path(bundle.name)).href);
    });

    for (const tag of bundle.tags) {
      it(`registers ${tag} on import, with no other setup`, () => {
        expect(registered_before_import.get(tag)).toBeUndefined();
        expect(customElements.get(tag)).toBeDefined();
      });
    }

    if (bundle.name === 'editor') {
      it('upgrades an <fsl-editor> and mounts CodeMirror on its FSL', async () => {
        const el = document.createElement('fsl-editor') as LoadedEditor;
        el.fsl   = 'a -> b;';
        document.body.append(el);
        await el.updateComplete;
        expect(el.view).not.toBeNull();
        expect(el.view!.state.doc.toString()).toBe('a -> b;');
        expect(el.shadowRoot?.querySelector('.cm-editor')).not.toBeNull();
        el.remove();
      });
    }

  });

}
