import { describe, it, expect, vi } from 'vitest';
import { sm }                                    from '../jssm.js';
import * as jv                                   from '../jssm_viz.js';
import { extract_state_fills, patch_state_fill } from '../fsl_svg_patch.js';
import { render_fence_html, transform_markdown } from '../fsl_fence_render.js';
import { replay }                                from '../fsl_replay.js';
import { parse_tape, ReplayError }               from '../fsl_stimulus_tape.js';
import { canonicalize, canonical_config }        from '../fsl_canonical.js';

// ---------------------------------------------------------------- B-V1
describe('B-V1 action labels containing < > " render (colored_label escaping)', () => {
  for (const src of [
    `a 'x < 5' -> b;`,                          // into a terminal state: HTML-label branch
    `a 'x > 5' -> b;`,
    `a 'say "hi"' -> b; b 'z' -> a;`,           // base-kind pair: plain-quoted branch
    `graph_layout: tonal; a 'x < 5' -> b;`,     // tonal provider shares the edge builder
  ]) {
    it(`renders ${src}`, () => expect(jv.fsl_to_svg_string(src)).resolves.toContain('<svg'));
  }
});

// ---------------------------------------------------------------- B-V2
describe('B-V2 fill extraction/patching keys decode graphviz numeric entities', () => {
  it('a hyphenated state name is found and patchable', async () => {
    const svg = await jv.fsl_to_svg_string('Idle -> "In-Progress" -> Done;');
    expect(extract_state_fills(svg).has('In-Progress')).toBe(true);
    expect(patch_state_fill(svg, 'In-Progress', '#ff0000')).not.toBe(svg);
  });
  it('a run of spaces (graphviz emits &#160;) is found', async () => {
    const svg = await jv.fsl_to_svg_string('"a  b" -> c;');
    expect(extract_state_fills(svg).has('a  b')).toBe(true);
  });
  it('fence code spans carry the diagram colour of a hyphenated state', async () => {
    const html = await render_fence_html('Idle -> "In-Progress" -> Done;', 'fsl code');
    expect(html).toMatch(/data-state="In-Progress" style="color:/);
  });
});

// ---------------------------------------------------------------- B-V3
describe('B-V3 state_svg_label_texts undoes DOT backslash escaping', () => {
  it('a backslash state name derives the label graphviz actually drew', async () => {
    const src  = String.raw`"a\\b" -> c;`;                // state literally named  a\b
    const svg  = await jv.fsl_to_svg_string(src);
    const lab  = jv.state_svg_label_texts(sm`${src}`).get(String.raw`a\b`);
    expect(lab).toBe(String.raw`a\b`);
    expect(new Set(extract_state_fills(svg).keys()).has(lab!)).toBe(true);
  });
  it('tonal draws a single backslash in a state title and an action label', async () => {
    // graphviz's JSON xdot text doubles every backslash; tonal must undo it
    const svg = await jv.fsl_to_svg_string(String.raw`graph_layout: tonal; "a\\b" 'x\\y' -> c;`, { tonal: { id_prefix: 't' } });
    expect(svg).toContain(String.raw`>a\b</text>`);
    expect(svg).toContain(String.raw`>x\y</text>`);
    expect(svg).not.toContain('\\\\');
  });
});

// ---------------------------------------------------------------- B-V4
describe('B-V4 replay keeps data on stimuli that carry no data', () => {
  it('matches a live run', () => {
    const SRC = "Locked 'coin' -> Unlocked; Unlocked 'push' -> Locked;";
    const t = parse_tape(['{"fsl_tape":1,"machine":{}}',
                          '{"op":"action","name":"coin","data":{"n":1}}',
                          '{"op":"action","name":"push"}'].join('\n'));
    const live = sm`${SRC}`;
    live.action('coin', { n: 1 });
    live.action('push');
    const r = replay(SRC, t);
    expect(r.final_data).toEqual(live.data());     // { n: 1 }
    expect(r.canonical).toBe(live.canonical());
  });
});

// ---------------------------------------------------------------- B-V5
describe('B-V5 transform_markdown fence scanning', () => {
  it('renders fences in a CRLF document', async () => {
    const out = await transform_markdown('# Doc\r\n\r\n```fsl code\r\na -> b;\r\n```\r\n');
    expect(out).toContain('fsl-fence');
  });
  it('leaves an fsl example inside a ~~~ code block untouched', async () => {
    const doc = '~~~markdown\n```fsl\na -> b;\n```\n~~~\n';
    expect(await transform_markdown(doc)).toBe(doc);
  });
});

// ---------------------------------------------------------------- B-V6
describe('B-V6 rendered fence HTML contains no blank line (would end a Markdown HTML block)', () => {
  for (const [info, body] of [['fsl dot', 'a -> b;'], ['fsl code', 'a -> b;\n\nb -> c;']]) {
    it(`${info} has no blank line`, async () => {
      const out = await transform_markdown('```' + info + '\n' + body + '\n```\n');
      expect(out.trimEnd()).not.toMatch(/\n[ \t]*\n/);
    });
  }
});

// ---------------------------------------------------------------- B-V7
describe('B-V7 a fence that fails after parsing becomes an error box, not a rejected document', () => {
  it('jpeg in a non-Canvas runtime', async () => {
    const out = await transform_markdown('```fsl code\nx -> y;\n```\n\n```fsl jpeg\na -> b;\n```\n');
    expect(out).toContain('fsl-error-box');
    expect(out).toContain('data-state="x"');        // the healthy fence still rendered
  });
});

// ---------------------------------------------------------------- B-V8
describe('B-V8 canonicalize follows JSON.stringify value semantics', () => {
  it('different Dates do not collide', () => {
    expect(canonical_config('s', { at: new Date(0) })).not.toBe(canonical_config('s', { at: new Date(1) }));
    expect(canonicalize({ at: new Date(0) })).toBe('{"at":"1970-01-01T00:00:00.000Z"}');
  });
  it('sparse arrays, functions and symbols produce valid JSON', () => {
    // eslint-disable-next-line no-sparse-arrays
    expect(canonicalize([1, , 3])).toBe('[1,null,3]');
    expect(canonicalize({ a: () => 1, b: 2 })).toBe('{"b":2}');
    expect(canonicalize([() => 1, Symbol('s')])).toBe('[null,null]');
  });
});

// ---------------------------------------------------------------- B-V9
describe('B-V9 hide_state_labels draws no text in the SVG', () => {
  it('does not fall back to the graphviz node id', async () => {
    const svg = await jv.fsl_to_svg_string('"Green Light" -> "Red Light";', { hide_state_labels: true });
    const node_texts = [...svg.matchAll(/<g id="node\d+" class="node">([\s\S]*?)<\/g>/g)]
      .flatMap(m => [...m[1].matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(t => t[1]));
    expect(node_texts).toEqual([]);
  });
});

// ---------------------------------------------------------------- B-V10
describe('B-V10 width/height make the image fit the block', () => {
  it('the svg is constrained to the sized wrapper', async () => {
    const html = await render_fence_html('a -> b -> c -> d;', 'fsl image width=120');
    expect(html).toMatch(/<svg[^>]*style="[^"]*max-width:100%/);
  });
});

// ---------------------------------------------------------------- B-V11
describe('B-V11 raster fences encode base64 without Buffer (browser path)', () => {
  it('a >125 KB gif does not overflow the call stack', async () => {
    const BIG = 'Idle => Loading => Ready => Done => Archived => Purged => Idle; Loading -> Failed -> Retrying -> Loading; Ready -> Idle; Failed -> Idle; Done -> Reopened -> Ready;';
    await render_fence_html('a -> b;', 'fsl png');          // warm the resvg font cache, which itself uses Buffer
    vi.stubGlobal('Buffer', undefined);
    try {
      const html = await render_fence_html(BIG, 'fsl gif');
      expect(html).toContain('data:image/gif;base64,R0lGODlh');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// ---------------------------------------------------------------- B-V12
describe('B-V12 parse_tape rejects non-object lines with a ReplayError', () => {
  it('null header', () => expect(() => parse_tape('null')).toThrow(ReplayError));
  it('null stimulus', () => expect(() => parse_tape('{"fsl_tape":1,"machine":{}}\nnull')).toThrow(ReplayError));
});
