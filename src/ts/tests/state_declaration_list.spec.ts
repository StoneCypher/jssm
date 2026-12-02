import * as jssm from '../jssm';
import { fslSemanticSpans } from '../language_service/semantic_spans.js';
import { fslDiagnostics }   from '../language_service/diagnostics.js';
import type { FslSourceLocation } from '../jssm_types';

const { sm, parse } = jssm;

const slice = (src: string, loc: FslSourceLocation) =>
  src.slice(loc.start.offset, loc.end.offset);

const names = (src: string): unknown[] =>
  parse(src).map((n: { name: unknown }) => n.name);





// fsl#1985: `state a, b, c : { … };` — a CSS-selector-style comma list of
// state-declaration subjects sharing one style block.  It is sugar for one
// `state x : { … };` statement per subject.

describe('comma-list state declarations — parse', () => {

  test('a three-member list yields three state_declaration nodes', () => {
    expect(parse('state a, b, c : { color: red; };')).toEqual([
      { key: 'state_declaration', name: 'a', value: [{ key: 'color', value: '#ff0000ff' }] },
      { key: 'state_declaration', name: 'b', value: [{ key: 'color', value: '#ff0000ff' }] },
      { key: 'state_declaration', name: 'c', value: [{ key: 'color', value: '#ff0000ff' }] }
    ]);
  });

  test('is identical to writing each declaration separately', () => {
    expect(parse('state a, b : { color: red; shape: circle; }; a -> b;'))
      .toEqual(parse('state a : { color: red; shape: circle; }; state b : { color: red; shape: circle; }; a -> b;'));
  });

  test('each node gets its own item array', () => {
    const [a, b] = parse('state a, b : { color: red; };');
    expect(a.value).not.toBe(b.value);
    expect(a.value).toEqual(b.value);
  });

  test('a single subject is still a single, non-array node', () => {
    expect(parse('state a : { color: red; };')).toEqual([
      { key: 'state_declaration', name: 'a', value: [{ key: 'color', value: '#ff0000ff' }] }
    ]);
  });

  test('two members', () =>
    expect(names('state a, b : {};')).toEqual(['a', 'b']) );

  test('order is source order', () =>
    expect(names('state z, a, m : {};')).toEqual(['z', 'a', 'm']) );

  test('an empty body is allowed', () =>
    expect(parse('state a, b : {};').map((n: { value: unknown[] }) => n.value)).toEqual([[], []]) );

  test('nodes stay in document order around other terms', () =>
    expect(parse('x -> y; state a, b : {}; state c : {}; y -> x;').map((n: { key: string; name?: string }) => n.name ?? n.key))
      .toEqual(['transition', 'a', 'b', 'c', 'transition']) );

  describe('whitespace and comments', () => {

    test('no whitespace at all', () =>
      expect(names('state a,b,c:{};')).toEqual(['a', 'b', 'c']) );

    test('whitespace before the comma', () =>
      expect(names('state a ,b , c:{};')).toEqual(['a', 'b', 'c']) );

    test('newlines and tabs', () =>
      expect(names('state a,\n\tb\n,\n  c\n: {};')).toEqual(['a', 'b', 'c']) );

    test('block comments around the comma', () =>
      expect(names('state a /* one */ , /* two */ b : {};')).toEqual(['a', 'b']) );

    test('a line comment after the comma', () =>
      expect(names('state a, // first\n b : {};')).toEqual(['a', 'b']) );

  });

  describe('name forms', () => {

    test('quoted names', () =>
      expect(names('state "a b", "c,d" : {};')).toEqual(['a b', 'c,d']) );

    test('quoted names tight against the comma', () =>
      expect(names('state "x","y":{};')).toEqual(['x', 'y']) );

    test('mixed quoted and bareword names', () =>
      expect(names('state a,"b c",d : {};')).toEqual(['a', 'b c', 'd']) );

    test('unicode barewords', () =>
      expect(names('state ö,日本,Ωmega : {};')).toEqual(['ö', '日本', 'Ωmega']) );

    test('astral-plane barewords', () =>
      expect(names('state 𝒜,𝒞 : {};')).toEqual(['𝒜', '𝒞']) );

    test('barewords with digits and underscores', () =>
      expect(names('state a1,_b,c_2 : {};')).toEqual(['a1', '_b', 'c_2']) );

    test('a keyword-like bareword as a member', () =>
      expect(names('state state, on : {};')).toEqual(['state', 'on']) );

    test('group references', () =>
      expect(names('state &g, & h : {};')).toEqual([
        { key: 'group_ref', name: 'g' },
        { key: 'group_ref', name: 'h' }
      ]) );

    test('a group reference tight against the comma', () =>
      expect(names('state &g,a : {};')).toEqual([{ key: 'group_ref', name: 'g' }, 'a']) );

    test('a quoted group reference', () =>
      expect(names('state &"g h", a : {};')).toEqual([{ key: 'group_ref', name: 'g h' }, 'a']) );

    test('mixed groups and states', () =>
      expect(names('state a, &g, "b" : {};')).toEqual(['a', { key: 'group_ref', name: 'g' }, 'b']) );

  });

  describe('parse errors', () => {

    test('a trailing comma', () =>
      expect(() => parse('state a, : {};')).toThrow() );

    test('a leading comma', () =>
      expect(() => parse('state , a : {};')).toThrow() );

    test('a doubled comma', () =>
      expect(() => parse('state a,, b : {};')).toThrow() );

    test('space-separated names are not a list', () =>
      expect(() => parse('state a b : {};')).toThrow() );

    test('a bracketed list is not a subject', () =>
      expect(() => parse('state [a b] : {};')).toThrow() );

    // TODO: Atom's quote-it suggestion swallows the trailing list comma
    // ("a.b,"); only the targeted bareword is asserted until Atom learns the
    // list context.
    test('an illegal bareword member keeps its targeted message (first member)', () =>
      expect(() => parse('state a.b, c : {};')).toThrow(/bareword "a\.b/) );

    test('an illegal bareword member keeps its targeted message (last member)', () =>
      expect(() => parse('state c, a.b : {};')).toThrow(/bareword "a\.b" contains/) );

    test('an illegal bareword group member keeps its targeted message', () =>
      expect(() => parse('state &a.b, c : {};')).toThrow(/bareword "a\.b/) );

    test('a comma in a transition is still a targeted bareword error', () =>
      expect(() => parse('a, b -> c;')).toThrow(/bareword "a," contains ","/) );

    test('a missing body', () =>
      expect(() => parse('state a, b ;')).toThrow() );

    const message = (src: string): string => {
      try { parse(src); } catch (error) { return (error as Error).message; }
      throw new Error(`expected ${src} to fail`);
    };

    test('an unterminated subject asks for a comma or colon', () =>
      expect(message('state a')).toBe('Expected ",", ":", or whitespace but end of input found.') );

    test('a dangling comma asks for another subject', () =>
      expect(message('state a,')).toBe('Expected state name or group reference or whitespace but end of input found.') );

    test('a bare & names the expected subject', () =>
      expect(message('state & : {};')).toMatch(/state name or group reference.* but "&" found/) );

    test('a leading comma names the expected subject', () =>
      expect(message('state , a : {};')).toMatch(/state name or group reference.* but "," found/) );

    test('no message leaks a raw surrogate character class', () => {
      for (const src of ['state a', 'state a,', 'state & : {};', 'state , a : {};', 'state a,: {};', 'state &g', 'state a b : {};']) {
        expect(message(src)).not.toMatch(/\\uD8|[\uD800-\uDFFF]/);
      }
    });

  });

});





describe('comma-list state declarations — source locations', () => {

  const src  = 'state alpha, "be ta",&g : { color: red; };';
  const tree = parse(src, { locations: true });

  test('each node carries the whole statement as loc', () => {
    for (const n of tree) {
      expect(slice(src, n.loc)).toBe(src);
    }
  });

  test('each node carries its own name_loc', () =>
    expect(tree.map((n: { name_loc: FslSourceLocation }) => slice(src, n.name_loc)))
      .toEqual(['alpha', '"be ta"', '&g']) );

  test('no locations without the option', () => {
    for (const n of parse(src)) {
      expect(n.loc).toBeUndefined();
      expect(n.name_loc).toBeUndefined();
    }
  });

});





describe('comma-list state declarations — compile and runtime', () => {

  test('every listed state gets the shared style', () => {
    const m = sm`state a, b, c : { background-color: tan; shape: circle; }; a -> b -> c;`;
    for (const s of ['a', 'b', 'c']) {
      expect(m.style_for(s).backgroundColor).toBe('#d2b48cff');
      expect(m.style_for(s).shape).toBe('circle');
      expect(m.state_declaration(s).backgroundColor).toBe('#d2b48cff');
    }
  });

  test('unlisted states are unaffected', () => {
    const m = sm`state a, b : { shape: circle; }; a -> b -> c;`;
    expect(m.state_declaration('c')).toBeUndefined();
    expect(m.style_for('c').shape).not.toBe('circle');
  });

  test('state_declarations has one entry per listed state', () => {
    const m = sm`state a, b : { color: red; }; a -> b;`;
    expect([...m.state_declarations().keys()]).toEqual(['a', 'b']);
  });

  test('compiles to the same config as separate declarations', () =>
    expect(jssm.compile(parse('state a, b : { color: red; }; a -> b;')))
      .toEqual(jssm.compile(parse('state a : { color: red; }; state b : { color: red; }; a -> b;'))) );

  test('states named only in a list behave like states named only in a single declaration', () => {
    const listed = sm`state x, y : { color: red; }; a -> b;`,
          single = sm`state x : { color: red; }; state y : { color: red; }; a -> b;`;
    expect(listed.states()).toEqual(single.states());
    expect(listed.state_declaration('x')).toEqual(single.state_declaration('x'));
  });

  test('a shared label applies to every listed state', () => {
    const m = sm`state a, b : { label: "Same"; }; a -> b;`;
    expect(m.label_for('a')).toBe('Same');
    expect(m.label_for('b')).toBe('Same');
  });

  test('mixes with single declarations of other states', () => {
    const m = sm`
      state a, b : { background-color: tan; };
      state c    : { background-color: red; label: "Sea"; };
      a -> b -> c;
    `;
    expect(m.style_for('a').backgroundColor).toBe('#d2b48cff');
    expect(m.style_for('b').backgroundColor).toBe('#d2b48cff');
    expect(m.style_for('c').backgroundColor).toBe('#ff0000ff');
    expect(m.label_for('c')).toBe('Sea');
  });

  test('two disjoint lists', () => {
    const m = sm`state a, b : { shape: circle; }; state c, d : { shape: box; }; a -> b -> c -> d;`;
    expect(['a', 'b', 'c', 'd'].map(s => m.style_for(s).shape)).toEqual(['circle', 'circle', 'box', 'box']);
  });

  test('per-state property bindings are made for every listed state', () => {
    const m = sm`property p default 0; state a, b : { property: p 5; }; a -> b -> c;`;
    expect(m.prop('p')).toBe(5);
    m.go('b');
    expect(m.prop('p')).toBe(5);
    m.go('c');
    expect(m.prop('p')).toBe(0);
  });

  test('a group reference in the list registers group style for its members', () => {
    const m = sm`&g : [x y]; state &g, a : { shape: circle; }; a -> x -> y -> z;`;
    expect(['a', 'x', 'y', 'z'].map(s => m.style_for(s).shape))
      .toEqual(['circle', 'circle', 'circle', m.style_for('z').shape]);
    expect(m.style_for('z').shape).not.toBe('circle');
    expect(m.state_declaration('x')).toBeUndefined();
  });

  // fsl#1985: a state declared more than once merges its blocks in source
  // order, later items winning — so a shared style can come from a list and
  // per-state settings from a separate statement, CSS-style.
  describe('repeated declarations merge, later wins', () => {

    test("the issue's use case: shared style in a list, per-state labels", () => {
      const m = sm`
        state foo, bar : { background-color: tan; shape: box; };
        state foo : { label: "Foo"; };
        state bar : { label: "Bar"; };
        foo -> bar;
      `;
      expect(m.label_for('foo')).toBe('Foo');
      expect(m.label_for('bar')).toBe('Bar');
      for (const s of ['foo', 'bar']) {
        expect(m.style_for(s).backgroundColor).toBe('#d2b48cff');
        expect(m.style_for(s).shape).toBe('box');
      }
    });

    test('a later single statement overrides the list for that state only', () => {
      const m = sm`state a, b : { shape: circle; color: red; }; state a : { shape: box; }; a -> b;`;
      expect(m.style_for('a').shape).toBe('box');
      expect(m.style_for('a').color).toBe('#ff0000ff');
      expect(m.style_for('b').shape).toBe('circle');
    });

    test('a later list overrides an earlier single statement', () => {
      const m = sm`state a : { shape: box; color: red; }; state a, b : { shape: circle; }; a -> b;`;
      expect(m.style_for('a').shape).toBe('circle');
      expect(m.style_for('a').color).toBe('#ff0000ff');
      expect(m.style_for('b').shape).toBe('circle');
      expect(m.style_for('b').color).not.toBe('#ff0000ff');
    });

    test('a state in two lists merges both', () => {
      const m = sm`state a, b : { color: red; }; state b, c : { shape: circle; }; a -> b -> c;`;
      expect(m.state_declaration('b').color).toBe('#ff0000ff');
      expect(m.state_declaration('b').shape).toBe('circle');
      expect(m.state_declaration('a').shape).toBeUndefined();
      expect(m.state_declaration('c').color).toBeUndefined();
    });

    test('a state repeated inside one list is harmless', () => {
      const m = sm`state a, a : { color: red; }; a -> b;`;
      expect(m.state_declarations().size).toBe(1);
      expect(m.style_for('a').color).toBe('#ff0000ff');
    });

    test('the merged declaration lists items in source order', () =>
      expect(sm`state a, b : { color: red; }; state a : { shape: box; }; a -> b;`.state_declaration('a').declarations)
        .toEqual([{ key: 'color', value: '#ff0000ff' }, { key: 'shape', value: 'box' }]) );

    test('merging does not mutate the raw declarations', () => {
      const m   = sm`state a, b : { color: red; }; state a : { shape: box; }; a -> b;`;
      const raw = m.raw_state_declarations() as Array<{ state: string; declarations: unknown[] }>;
      expect(raw.map(d => [d.state, d.declarations.length])).toEqual([['a', 1], ['b', 1], ['a', 1]]);
    });

    test('a merged machine has no diagnostics', () =>
      expect(fslDiagnostics('state a, b : { color: red; }; state a : { label: "A"; }; a -> b;')).toEqual([]) );

    describe('genuine conflicts still throw', () => {

      test('a label from a list and a label from a single statement', () =>
        expect(() => sm`state a, b : { label: "Same"; }; state a : { label: "A"; }; a -> b;`)
          .toThrow(/may only have one state-label/) );

      test('a label in a list naming a state twice', () =>
        expect(() => sm`state a, a : { label: "A"; }; a -> b;`)
          .toThrow(/may only have one state-label/) );

      test('a property bound twice to one state', () =>
        expect(() => sm`property p default 0; state a, a : { property: p 1; }; a -> b;`)
          .toThrow(/may only bind a property once/) );

      test('a property bound by a list and by a single statement', () =>
        expect(() => sm`property p default 0; state a, b : { property: p 1; }; state a : { property: p 2; }; a -> b;`)
          .toThrow(/may only bind a property once/) );

      test('the conflict is reported as an editor diagnostic', () => {
        const d = fslDiagnostics('state a, a : { label: "A"; }; a -> b;');
        expect(d).toHaveLength(1);
        expect(d[0].message).toMatch(/may only have one state-label/);
      });

    });

  });

  describe('repeated group metadata merges, later wins', () => {

    test('a group in a list keeps metadata from an earlier statement', () => {
      const m = sm`&g : [x y]; state &g : { color: red; }; state &g, a : { shape: box; }; a -> x -> y;`;
      expect(m.style_for('x').color).toBe('#ff0000ff');
      expect(m.style_for('x').shape).toBe('box');
      expect(m.style_for('a').shape).toBe('box');
      expect(m.style_for('a').color).not.toBe('#ff0000ff');
    });

    test('a later group block overrides a repeated key', () => {
      const m = sm`&g : [x]; state &g : { color: red; shape: box; }; state &g : { color: blue; }; x -> y;`;
      expect(m.style_for('x').color).toBe('#0000ffff');
      expect(m.style_for('x').shape).toBe('box');
    });

    test('a group repeated inside one list is harmless', () => {
      const m = sm`&g : [x]; state &g, &g : { color: red; }; x -> y;`;
      expect(m.style_for('x').color).toBe('#ff0000ff');
    });

    test('per-state declarations still override merged group metadata', () => {
      const m = sm`&g : [x y]; state &g, x : { color: red; }; state x : { color: blue; }; x -> y;`;
      expect(m.style_for('x').color).toBe('#0000ffff');
      expect(m.style_for('y').color).toBe('#ff0000ff');
    });

    test('two labels for one group still throw', () =>
      expect(() => sm`&g : [x]; state &g : { label: "A"; }; state &g : { label: "B"; }; x -> y;`)
        .toThrow(/cannot redefine 'state-label'/) );

    test('a key repeated inside the later block still throws', () =>
      expect(() => sm`&g : [x]; state &g : { shape: box; }; state &g : { color: red; color: blue; }; x -> y;`)
        .toThrow(/cannot redefine 'color'/) );

  });

});





describe('comma-list state declarations — language service', () => {

  test('every listed state gets a state span', () => {
    const doc   = 'state alpha, "be ta" : { color: red; };';
    const spans = fslSemanticSpans(doc).filter(s => s.kind === 'state');
    expect(spans.map(s => doc.slice(s.from, s.to))).toEqual(['alpha', '"be ta"']);
    expect(spans.map(s => s.value)).toEqual(['alpha', 'be ta']);
  });

  test('a shared color is reported once, not once per state', () => {
    const doc    = 'state a, b, c : { color: crimson; };';
    const colors = fslSemanticSpans(doc).filter(s => s.kind === 'color');
    expect(colors).toHaveLength(1);
    expect(doc.slice(colors[0].from, colors[0].to)).toBe('crimson');
  });

  test('a shared shape enum is reported once, not once per state', () => {
    const doc   = 'state a, b : { shape: circle; };';
    const enums = fslSemanticSpans(doc).filter(s => s.kind === 'enum');
    expect(enums).toHaveLength(1);
    expect(doc.slice(enums[0].from, enums[0].to)).toBe('circle');
  });

  test('a clean list machine has no diagnostics', () =>
    expect(fslDiagnostics('state a, b : { color: red; }; a -> b;')).toEqual([]) );

});
