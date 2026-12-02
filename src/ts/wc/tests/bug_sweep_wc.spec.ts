/**
 * @vitest-environment jsdom
 */
import '../fsl_instance_wc.define';
import '../fsl_viz_wc.define';
import '../fsl_editor_wc.define';
import '../widgets.define';
import '../fsl_effective_properties_wc.define';
import { embed_snippet_for } from '../fsl_toolbar_wc';
import type { FslInstance } from '../fsl_instance_wc';

const sleep = (ms: number): Promise<void> => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
const mk = (fsl: string): FslInstance => { const h = document.createElement('fsl-instance') as FslInstance; h.setAttribute('fsl', fsl); return h; };

describe('B-W1 <fsl-hook> keeps the action payload', () => {
  it('do(action, data) with a hook that does not touch m.data commits the payload', async () => {
    const host = mk("A 'go' -> B;"); host.data = { n: 1 };
    const hk = document.createElement('fsl-hook'); hk.setAttribute('kind', 'any transition'); hk.textContent = 'void m.from;';
    host.append(hk); document.body.append(host); await host.updateComplete;
    expect(host.do('go', { n: 5 })).toBe(true);
    expect(host.machine.data()).toEqual({ n: 5 });
    host.remove();
  });
  it('a hook that assigns m.data still wins', async () => {
    const host = mk("A 'go' -> B;"); host.data = 1;
    const hk = document.createElement('fsl-hook'); hk.setAttribute('kind', 'any transition'); hk.textContent = 'm.data = 42;';
    host.append(hk); document.body.append(host); await host.updateComplete;
    host.do('go', 5);
    expect(host.machine.data()).toBe(42);
    host.remove();
  });
});

describe('B-W2 <fsl-editor> survives a DOM move', () => {
  it('re-mounts CodeMirror after disconnect + reconnect', async () => {
    const a = document.createElement('div'), b = document.createElement('div'); document.body.append(a, b);
    const ed: any = document.createElement('fsl-editor'); ed.fsl = "A 'go' -> B;"; a.append(ed); await ed.updateComplete;
    b.append(ed); await ed.updateComplete;
    expect(ed.view).not.toBeNull();
    expect(ed.view.state.doc.toString()).toBe("A 'go' -> B;");
    ed.fsl = "C 'go' -> D;"; await ed.updateComplete;
    expect(ed.view.state.doc.toString()).toBe("C 'go' -> D;");
    a.remove(); b.remove();
  });
});

describe('B-W3 <fsl-instance> reconnect keeps its machine', () => {
  it('a moved instance keeps its state', async () => {
    const host = mk("A 'go' -> B 'go' -> C;"); document.body.append(host); await host.updateComplete;
    host.do('go');
    const other = document.createElement('div'); document.body.append(other); other.append(host);
    expect(host.state()).toBe('B');
    host.do('go'); await host.updateComplete;
    expect(host.getAttribute('current-state')).toBe('C');
    other.remove();
  });
  it('a text-content instance that was live-edited can be moved', async () => {
    const host = document.createElement('fsl-instance') as FslInstance;
    host.append(document.createTextNode("A 'go' -> B;")); document.body.append(host); await host.updateComplete;
    host.fsl = "X 'go' -> Y;"; await host.updateComplete;
    const errors: string[] = [];
    const onerr = (e: ErrorEvent): void => { errors.push(e.message); e.preventDefault(); };
    addEventListener('error', onerr);
    const other = document.createElement('div'); document.body.append(other); other.append(host);
    removeEventListener('error', onerr);
    expect(errors).toEqual([]);
    expect(host.state()).toBe('X');
    other.remove();
  });
});

describe('B-W4 panels follow a live rebuild', () => {
  it('fsl-info-panel tracks the rebuilt machine', async () => {
    const host = mk("A 'go' -> B;");
    const ip: any = document.createElement('fsl-info-panel'); host.append(ip);
    document.body.append(host); await sleep(0); await host.updateComplete;
    host.fsl = "X 'jump' -> Y;"; await host.updateComplete; await sleep(0);
    expect(ip._current).toBe('X');
    host.do('jump'); await sleep(0);
    expect(ip._current).toBe('Y');
    host.remove();
  });
  it('fsl-effective-properties tracks the rebuilt machine', async () => {
    const host = mk(`property color default "red"; A 'go' -> B;`);
    const ep: any = document.createElement('fsl-effective-properties'); host.append(ep);
    document.body.append(host); await sleep(0); await host.updateComplete;
    host.fsl = `property size default "big"; X 'jump' -> Y;`; await host.updateComplete; await sleep(0);
    expect(ep._entries.map((e: [string, string]) => e[0])).toEqual(['size']);
    host.remove();
  });
});

describe('B-W5 FSL-source exports use the resolved source', () => {
  it('<fsl-export> FSL works for a <script type="text/fsl"> source', async () => {
    const host = document.createElement('fsl-instance') as FslInstance;
    const sc = document.createElement('script'); sc.type = 'text/fsl'; sc.textContent = "A 'go' -> B;"; host.append(sc);
    const ex: any = document.createElement('fsl-export'); host.append(ex);
    document.body.append(host); await host.updateComplete; await ex.updateComplete;
    const got: any[] = []; host.addEventListener('fsl-export', (e: any) => { got.push(e.detail); });
    [...ex.shadowRoot.querySelectorAll('.btn')].find((b: any) => b.textContent === 'FSL').click();
    expect(got[0].content).toBe("A 'go' -> B;");
    host.remove();
  });
});

describe('B-W6 embed snippet cannot be broken out of', () => {
  it('a </script> inside an FSL label stays inside the script element', () => {
    const fsl = 'a -> b;\nstate b: { label: "</script><img src=x onerror=alert(1)>"; };';
    const doc = new DOMParser().parseFromString(`<body>${embed_snippet_for(fsl)}</body>`, 'text/html');
    expect(doc.querySelector('img')).toBeNull();
    expect(doc.querySelectorAll(':scope fsl-instance script[type="text/fsl"]').length).toBe(1);
  });
});

describe('B-W7 <fsl-viz> lifecycle', () => {
  it('standalone viz moved mid-render still renders', async () => {
    const a = document.createElement('div'), b = document.createElement('div'); document.body.append(a, b);
    const viz: any = document.createElement('fsl-viz'); viz.setAttribute('fsl', 'MoveA -> MoveB;');
    a.append(viz); await viz.updateComplete; b.append(viz);
    await sleep(2500);
    expect(viz._svg).toContain('<svg');
    a.remove(); b.remove();
  });
  it('nested viz synchronously re-appended holds exactly one subscription', async () => {
    const host = mk("Off 'flip' -> On 'unflip' -> Off;");
    const viz: any = document.createElement('fsl-viz'); host.append(viz);
    document.body.append(host); host.append(viz);   // disconnect + connect in one task
    await sleep(2500);
    let renders = 0; const orig = viz._rerenderFromHostMachine.bind(viz);
    viz._rerenderFromHostMachine = () => { renders++; return orig(); };
    host.do('flip'); expect(renders).toBe(1);
    viz.remove(); renders = 0; host.do('unflip'); expect(renders).toBe(0);
    host.remove();
  });
});

describe('B-W7b <fsl-info-panel> deferred-bind race', () => {
  it('a synchronously re-appended info panel subscribes once', async () => {
    const host = mk("Off 'flip' -> On 'unflip' -> Off;");
    const ip: any = document.createElement('fsl-info-panel'); host.append(ip);
    document.body.append(host); host.append(ip);
    await sleep(0);
    let refreshes = 0; const orig = ip._refresh.bind(ip);
    ip._refresh = (h: any) => { refreshes++; return orig(h); };
    host.do('flip'); expect(refreshes).toBe(1);
    ip.remove(); refreshes = 0; host.do('unflip'); expect(refreshes).toBe(0);
    host.remove();
  });
});
