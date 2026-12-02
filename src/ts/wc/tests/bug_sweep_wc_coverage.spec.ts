/**
 * @vitest-environment jsdom
 */
// Branch coverage for the bug-sweep web-component fixes that the per-finding
// spec does not reach: a transition on a rebuilt machine in
// <fsl-effective-properties>, `source` before a build, and the
// `host.fsl || host.source` fallback in <fsl-stochastic> and <fsl-toolbar>.
import { describe, it, expect, beforeAll } from 'vitest';
import '../fsl_instance_wc.define';
import '../widgets.define';
import '../fsl_effective_properties_wc.define';
import { FslStochastic } from '../fsl_stochastic_wc';
import type { FslInstance } from '../fsl_instance_wc';

const sleep = (ms: number): Promise<void> => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

beforeAll(() => {
  if (!customElements.get('fsl-stochastic')) { customElements.define('fsl-stochastic', FslStochastic); }
});

const scripted = (fsl: string): FslInstance => {
  const host = document.createElement('fsl-instance') as FslInstance;
  const sc   = document.createElement('script');
  sc.type = 'text/fsl';
  sc.textContent = fsl;
  host.append(sc);
  return host;
};

describe('bug-sweep web-component coverage', () => {

  it('<fsl-effective-properties> refreshes on a transition of the rebuilt machine', async () => {
    const host = document.createElement('fsl-instance') as FslInstance;
    host.setAttribute('fsl', `property color default "red"; A 'go' -> B;`);
    const ep: any = document.createElement('fsl-effective-properties');
    host.append(ep);
    document.body.append(host);
    await sleep(0); await host.updateComplete;
    host.fsl = `property size default "big"; X 'jump' -> Y; state Y: { property: size "small"; };`;
    await host.updateComplete; await sleep(0);
    host.do('jump'); await sleep(0);
    expect(ep._entries).toEqual([['size', 'small']]);
    host.remove();
  });

  it('`source` is the attribute text before any machine is built', () => {
    const host = document.createElement('fsl-instance') as FslInstance;
    expect(host.source).toBe('');
    host.setAttribute('fsl', 'a -> b;');
    expect(host.source).toBe('a -> b;');
  });

  it('<fsl-stochastic> runs against a <script type="text/fsl"> source', async () => {
    const host  = scripted("a 'go' -> b; b 'back' -> a;");
    const panel = document.createElement('fsl-stochastic') as FslStochastic;
    panel.setAttribute('slot', 'stochastic');
    host.append(panel);
    document.body.append(host);
    await host.updateComplete; await panel.updateComplete;
    panel.runs = 3;
    panel.run();
    expect((panel as any)._error).toBeNull();
    await panel.play();
    expect((panel as any)._error).toBeNull();
    host.remove();
  });

  it('<fsl-toolbar> exports and validates the resolved source of a scripted instance', async () => {
    const host = scripted("A 'go' -> B;");
    const tb: any = document.createElement('fsl-toolbar');
    host.append(tb);
    document.body.append(host);
    await host.updateComplete; await tb.updateComplete;
    const exported: any[]  = [];
    const validated: any[] = [];
    host.addEventListener('fsl-export',   (e: any) => { exported.push(e.detail); });
    host.addEventListener('fsl-validate', (e: any) => { validated.push(e.detail); });
    await tb._export('fsl');
    tb._fireAction('fsl-validate');
    expect(exported[0].content).toBe("A 'go' -> B;");
    expect(validated[0].fsl).toBe("A 'go' -> B;");
    host.remove();
  });

});
