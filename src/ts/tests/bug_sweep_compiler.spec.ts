import { describe, test, expect } from 'vitest';
import { sm, from, parse, compile } from '../jssm';
import { to_graphemes, getcp, setbyte } from '../fsl_strings';
import { compare, equals, list_of } from '../fsl_containers';

const edges = (src: string) => compile(parse(src)).transitions.map(e => [e.from, e.to, e.after_time, e.probability]);

describe('B-C1 after-unit needs a word boundary', () => {
  test('`<- after 10 done` is 10 s into state "done"', () =>
    expect(edges('waiting <- after 10 done;')).toEqual([['done', 'waiting', 10_000, undefined]]));
  test('explicit units still work', () => {
    expect(edges('a after 5 mins -> b;')[0][2]).toBe(300_000);
    expect(edges('w <- after 5 m done;')[0][2]).toBe(300_000);
  });
});

describe('B-C4 decoration before a back-only arrow is rejected, not dropped', () => {
  test.each(['a 40% <- b;', "a 'x' <- b;", 'a after 3 <= b;'])('%s throws', src =>
    expect(() => from(src)).toThrow(/write it after the arrow/));
  test("a <- 'x' b keeps its action", () =>
    expect(from("a <- 'x' b;").list_edges()[0].action).toBe('x'));
});

describe('B-C2 overlapping groups resolve to a member SET', () => {
  test('diamond group source builds', () =>
    expect(from("&p: [s]; &q: [s]; &r: [&p &q]; &r 'e' -> t;").list_edges()).toHaveLength(1));
  test('statesIn is de-duplicated', () =>
    expect(from('&p: [s]; &q: [s]; &r: [&p &q]; z -> s;').statesIn('r')).toEqual(['s']));
});

describe('B-C3 group source does not replicate the chain tail', () => {
  test('&g -> c -> d', () =>
    expect(from('&g: [a b]; &g -> c -> d;').list_edges()).toHaveLength(3));
});

describe('B-C5 state-class / group blocks', () => {
  test('image: in state: {} builds', () =>
    expect(from('state: { image: "x.png"; }; a -> b;').style_for('a').image).toBe('x.png'));
  test('property: in state: {} is a clear compile error', () =>
    expect(() => from('property p default 0; state: { property: p 5; }; a -> b;')).toThrow(/single state's declaration/));
});

describe('B-C10/B-C11 grammar tables', () => {
  test('EulerConstant parses', () =>
    expect(compile(parse('property x default EulerConstant; a -> b;')).property_definition[0].default_value).toBeCloseTo(0.5772156649, 9));
  test('CSS colour values', () => {
    const c = (n: string) => (parse(`state a: { color: ${n}; }; a -> b;`)[0] as any).value[0].value;
    expect(c('mediumpurple')).toBe('#9370dbff');
    expect(c('palevioletred')).toBe('#db7093ff');
    expect(c('DarkOrange')).toBe('#ff8c00ff');
  });
});

describe('B-C8/B-C14 strings', () => {
  test('skin-tone emoji is one grapheme', () => expect(to_graphemes('\u{1F44D}\u{1F3FD}')).toHaveLength(1));
  test('ZWJ onto U+2600 is one grapheme', () => expect(to_graphemes('\u{1F600}‍☀')).toHaveLength(1));
  test('non-integer index is out of range, not a crash', () => {
    expect(getcp('abc', 0.5)).toBeUndefined();
    expect(setbyte('abc', 0.5, 65)).toBeUndefined();
  });
});

describe('B-C7 list-valued machine_comment / machine_license', () => {
  test('one list statement is one statement', () =>
    expect(() => sm`machine_comment: ["one" "two"]; a -> b;`).not.toThrow());
});

describe('B-C12/B-C13/B-C15 misc', () => {
  test('second start_states with a weighted one is rejected', () =>
    expect(() => compile(parse('start_states: [a 50% b 50%]; start_states: [c]; a -> b; b -> c;'))).toThrow(/only start_states/));
  test('hyphenated language name', () =>
    expect(compile(parse('machine_language: "Luba-Katanga"; a -> b;')).machine_language).toBe('lu'));
  test('container compare is consistent with equals', () => {
    expect(equals(list_of(NaN), list_of(1))).toBe(false);
    expect(compare(list_of(NaN), list_of(1))).not.toBe(0);
  });
});
