/**
 * @vitest-environment jsdom
 */
import '../fsl_instance_wc.define';
import '../fsl_editor_wc.define';
import { bytes_to_base64url } from '../fsl_permalink';
import type { FslInstance } from '../fsl_instance_wc';
const sleep = (ms: number): Promise<void> => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
describe('B-W9 a bound editor follows host-side source changes', () => {
  it('shows the permalink-restored source the host is running', async () => {
    const seg = '0' + bytes_to_base64url(new TextEncoder().encode("Linked 'go' -> Shared;"));
    history.replaceState(null, '', `#pk=${seg}`);
    const host = document.createElement('fsl-instance') as FslInstance;
    host.id = 'pk'; host.setAttribute('fsl', "Declared 'go' -> Only;");
    const ed: any = document.createElement('fsl-editor'); ed.setAttribute('slot', 'editor'); host.append(ed);
    document.body.append(host);
    await sleep(50); await host.updateComplete; await ed.updateComplete;
    expect(host.state()).toBe('Linked');
    expect(ed.view.state.doc.toString()).toBe("Linked 'go' -> Shared;");
    host.remove(); history.replaceState(null, '', location.pathname);
  });
});
