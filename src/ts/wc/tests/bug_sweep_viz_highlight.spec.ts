/**
 * @vitest-environment jsdom
 */
import '../fsl_viz_wc.define';
const sleep = (ms: number): Promise<void> => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
describe('B-W8 clearHighlights fully restores', () => {
  it('removes the stroke-width that highlightTrace installed', async () => {
    const viz: any = document.createElement('fsl-viz'); viz.setAttribute('fsl', 'HA -> HB -> HC;');
    document.body.append(viz); await sleep(2500); await viz.updateComplete;
    viz.highlightTrace(['HA', 'HB']);
    viz.clearHighlights();
    for (const el of viz.shadowRoot.querySelectorAll(':scope .node *')) { expect((el as SVGElement).style.strokeWidth).toBe(''); }
    viz.remove();
  });
});
