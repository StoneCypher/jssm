
// Branch coverage for the bug-sweep fixes that the per-finding specs do not
// reach on their own (fsl_containers leaf ordering, replay transitions with
// data, hex entities in graphviz text, the native TS `__proto__` key, legacy
// serializations without `vals`, and a redefined `image` in a style block).

import { describe, test, expect } from 'vitest';
import { sm, from, serialize, deserialize } from '../jssm';
import { compare, equals, list_of }       from '../fsl_containers';
import { replay }                          from '../fsl_replay';
import { parse_tape }                      from '../fsl_stimulus_tape';
import { fsl_to_svg_string }               from '../jssm_viz';
import { extract_state_fills }             from '../fsl_svg_patch';
import { codegen }                         from '../cli/subcommands/codegen/codegen';

describe('compare over list leaves is total and consistent with equals', () => {

  test('ranks by type first: undefined < null < boolean < number < string < other', () => {
    // eslint-disable-next-line unicorn/prefer-bigint-literals -- tsconfig.test targets below ES2020, where bigint literals do not compile
    const order: unknown[] = [undefined, null, false, 1, 'a', BigInt(1)];
    for (let i = 0; i < order.length; i++) {
      for (let j = 0; j < order.length; j++) {
        const c = compare(list_of(order[i]), list_of(order[j]));
        expect(c).toBe(i === j ? 0 : (i < j ? -1 : 1));
      }
    }
  });

  test('NaN sorts after every other number, and NaN equals NaN', () => {
    expect(compare(list_of(NaN), list_of(1))).toBe(1);
    expect(compare(list_of(1), list_of(NaN))).toBe(-1);
    expect(compare(list_of(NaN), list_of(NaN))).toBe(0);
    expect(equals(list_of(NaN), list_of(NaN))).toBe(true);
  });

  test('same-type leaves order by value', () => {
    expect(compare(list_of('a'), list_of('b'))).toBe(-1);
    expect(compare(list_of('b'), list_of('a'))).toBe(1);
    expect(compare(list_of(true), list_of(true))).toBe(0);
  });

});

describe('replay passes stimulus data through on transitions too', () => {
  test('a transition stimulus with data commits that data', () => {
    const SRC = 'a -> b;';
    const t = parse_tape(['{"fsl_tape":1,"machine":{}}',
                          '{"op":"transition","name":"b","data":{"n":2}}'].join('\n'));
    const r = replay(SRC, t);
    expect(r.final_data).toEqual({ n: 2 });
  });
});

describe('graphviz hex character references are decoded', () => {
  test('a state label written with &#x2d; is keyed by its real name', async () => {
    const rendered = await fsl_to_svg_string('Idle -> "In-Progress";');
    const svg      = rendered.replaceAll('&#45;', '&#x2d;');
    expect(extract_state_fills(svg).has('In-Progress')).toBe(true);
  });
});

describe('native TypeScript codegen keeps a state named __proto__ as an own key', () => {
  test('the transitions table uses a computed key for __proto__', () => {
    const ts = codegen("__proto__ 'go' -> done;", { target: 'native:typescript', name: 'Proto' }).content;
    expect(ts).toContain("['__proto__']");
  });
});

describe('deserialize accepts a serialization without vals', () => {
  test('a pre-vals serialization still restores (defaults apply)', () => {
    const m   = from('val n : int default 0; a -> b;');
    const ser = serialize(m) as any;
    delete ser.vals;
    const back = deserialize('val n : int default 0; a -> b;', ser);
    expect(back.state()).toBe('a');
    expect(back.val('n')).toBe(0);
  });
});

describe('image in a class-level style block', () => {
  test('a second image in the same root state block is rejected', () => {
    expect(() => sm`state: { image: "x.png"; image: "y.png"; }; a -> b;`).toThrow();
  });
});
