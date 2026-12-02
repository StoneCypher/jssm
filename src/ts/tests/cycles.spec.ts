
 

import * as jssm from '../jssm';





const testdata = [

  [
    'basic cycle',
    '[a b c] -> +1;',
    [{from: ['a','b','c'], key: 'transition', se: {kind: '->', to: {key: 'cycle', value: 1}}}]
  ],

  [
    'negative cycle',
    '[a b c] -> -1;',
    [{from: ['a','b','c'], key: 'transition', se: {kind: '->', to: {key: 'cycle', value: -1}}}]
  ],

  [
    'nullary cycle',
    '[a b c] -> +0;',
    [{from: ['a','b','c'], key: 'transition', se: {kind: '->', to: {key: 'cycle', value: 0}}}]
  ],

  [
    'wide cycle',
    '[a b c] -> +2;',
    [{from: ['a','b','c'], key: 'transition', se: {kind: '->', to: {key: 'cycle', value: 2}}}]
  ],

  [
    'reverse basic cycle',
    '+1 <- [a b c];',
    [{from: {key: 'cycle', value: 1}, key: 'transition', se: {kind: '<-', to: ['a','b','c']}}]
  ],

  [
    'reverse negative cycle',
    '-1 <- [a b c];',
    [{from: {key: 'cycle', value: -1}, key: 'transition', se: {kind: '<-', to: ['a','b','c']}}]
  ],

  [
    'reverse nullary cycle',
    '+0 <- [a b c];',
    [{from: {key: 'cycle', value: 0}, key: 'transition', se: {kind: '<-', to: ['a','b','c']}}]
  ],

  [
    'reverse wide cycle',
    '+2 <- [a b c];',
    [{from: {key: 'cycle', value: 2}, key: 'transition', se: {kind: '<-', to: ['a','b','c']}}]
  ],

  [
    'bidi basic cycle',
    '+1 <- [a b c] -> +1;',
    [{from: {key: 'cycle', value:  1}, key: 'transition', se: {kind: '<-', se: {kind: '->', to: {key: 'cycle', value:  1}}, to: ['a','b','c']}}]
  ],

  [
    'bidi negative cycle',
    '-1 <- [a b c] -> -1;',
    [{from: {key: 'cycle', value: -1}, key: 'transition', se: {kind: '<-', se: {kind: '->', to: {key: 'cycle', value: -1}}, to: ['a','b','c']}}]
  ],

  [
    'bidi basic/negative cycle',
    '+1 <- [a b c] -> -1;',
    [{from: {key: 'cycle', value:  1}, key: 'transition', se: {kind: '<-', se: {kind: '->', to: {key: 'cycle', value: -1}}, to: ['a','b','c']}}]
  ],

  [
    'bidi nullary cycle',
    '+0 <- [a b c] -> +0;',
    [{from: {key: 'cycle', value:  0}, key: 'transition', se: {kind: '<-', se: {kind: '->', to: {key: 'cycle', value:  0}}, to: ['a','b','c']}}]
  ],

  [
    'bidi wide cycle',
    '+2 <- [a b c] -> -2;',
    [{from: {key: 'cycle', value:  2}, key: 'transition', se: {kind: '<-', se: {kind: '->', to: {key: 'cycle', value: -2}}, to: ['a','b','c']}}]
  ]

];





describe('cycle strategies', () => {


  const is_v = (label, str, v) =>
    test(`${label} (strategy ${str})`, () =>
      expect( jssm.parse(str) ).toEqual(v) );

  for (const [ label, code, res ] of testdata) { is_v(label, code, res); }

  // Relative targets compile: each member of the neighbouring list is
  // joined to the member N steps along it, wrapping around the ends
  // (StoneCypher/fsl#1933).

  const pairs = (fsl: string): Array<[string, string]> =>
    jssm.compile(jssm.parse(fsl)).transitions.map(t => [t.from, t.to] as [string, string]);

  describe('cycle compilation', () => {

    test('2-step cycle', () =>
      expect( pairs('[a b] -> +1;') ).toEqual([ ['a','b'], ['b','a'] ]) );

    test('5-step cycle', () =>
      expect( pairs('[a b c d e] -> +1;') )
        .toEqual([ ['a','b'], ['b','c'], ['c','d'], ['d','e'], ['e','a'] ]) );

    test('5-step reverse cycle', () =>
      expect( pairs('[a b c d e] -> -1;') )
        .toEqual([ ['a','e'], ['b','a'], ['c','b'], ['d','c'], ['e','d'] ]) );

    test('5-step two-step cycle (star)', () =>
      expect( pairs('[a b c d e] -> +2;') )
        .toEqual([ ['a','c'], ['b','d'], ['c','e'], ['d','a'], ['e','b'] ]) );

    test('an offset wider than the list wraps more than once', () =>
      expect( pairs('[a b c] -> +4;') ).toEqual([ ['a','b'], ['b','c'], ['c','a'] ]) );

    test('a negative offset wider than the list wraps more than once', () =>
      expect( pairs('[a b c] -> -4;') ).toEqual([ ['a','c'], ['b','a'], ['c','b'] ]) );

    test('nullary cycle is a self-loop on each member', () =>
      expect( pairs('[a b] -> +0;') ).toEqual([ ['a','a'], ['b','b'] ]) );

    test('a leading cycle counts from the list beside it', () =>
      expect( pairs('+1 <- [a b c];') ).toEqual([ ['a','b'], ['b','c'], ['c','a'] ]) );

    test('bidirectional cycle', () =>
      expect( pairs('-1 <- [a b c] -> +1;') )
        .toEqual([ ['a','c'], ['b','a'], ['c','b'], ['a','b'], ['b','c'], ['c','a'] ]) );

    test('a cycle counts along a named group', () =>
      expect( pairs('&G: [a b c]; &G -> +1;') ).toEqual([ ['a','b'], ['b','c'], ['c','a'] ]) );

    test('a cycle counts along a nested group in flattened order', () =>
      expect( pairs('&In: [b c]; &G: [a &In d]; &G -> +1;') )
        .toEqual([ ['a','b'], ['b','c'], ['c','d'], ['d','a'] ]) );

    test('a cycle at the end of a longer chain counts along the list before it', () =>
      expect( pairs('x -> [a b c] -> +2;') )
        .toEqual([ ['x','a'], ['x','b'], ['x','c'], ['a','c'], ['b','a'], ['c','b'] ]) );

    test('a leading cycle keeps the rest of the chain', () =>
      expect( pairs('+1 <- [a b] -> c -> d;') )
        .toEqual([ ['a','b'], ['b','a'], ['a','c'], ['b','c'], ['c','d'] ]) );

    test('an empty list yields no edges', () =>
      expect( pairs('[] -> +1; x -> y;') ).toEqual([ ['x','y'] ]) );

    test('arrow kind and actions follow each side of the arrow', () => {
      const edges = jssm.compile(jssm.parse("[a b c] 'next' <~=> 'prev' +1;")).transitions
        .map(t => [t.from, t.to, t.kind, t.action]);
      expect(edges).toEqual([
        ['a','b','main','next'],   ['b','a','forced','prev'],
        ['b','c','main','next'],   ['c','b','forced','prev'],
        ['c','a','main','next'],   ['a','c','forced','prev']
      ]);
    });

    test('a cycled group builds a working machine', () => {
      const m = jssm.sm`&Colors: [Green Yellow Red]; &Colors 'Proceed' => +1;`;
      expect(m.state()).toBe('Green');
      m.action('Proceed');
      m.action('Proceed');
      expect(m.state()).toBe('Red');
      m.action('Proceed');
      expect(m.state()).toBe('Green');
    });

    test('a state-specific declaration overrides a group cycle on the same action', () => {
      const m = jssm.sm`&G: [a b c]; &G 'go' -> +1; c 'go' -> z;`;
      expect(m.list_exits('c')).toEqual(['z']);
      expect(m.list_exits('a')).toEqual(['b']);
    });

    test('a state-specific declaration overrides a leading group cycle on the same action', () => {
      const m = jssm.sm`&G: [a b c]; -1 'go' -> &G; b 'go' -> z;`;
      expect(m.list_exits('b')).toEqual(['z']);
      expect(m.list_exits('a')).toEqual(['b']);
    });

    test('a literal-list cycle is not group-sourced, so it clashes with a state declaration', () =>
      expect( () => jssm.sm`&G: [q]; [a b] 'go' -> +1; a 'go' -> z;` ).toThrow(/already/) );

  });

  describe('relative target errors', () => {

    test('a cycle in the middle of a chain throws', () =>
      expect( () => pairs('[a b] -> +1 -> c;') )
        .toThrow('The relative target "+1" must be at the start or end of a transition chain, next to a list') );

    test('a cycle beside a single state throws', () =>
      expect( () => pairs('a -> -1;') )
        .toThrow('The relative target "-1" needs a list or group (such as [a b c] or &Name) next to it to count along, but found the single state "a"') );

    test('a cycle beside another relative target throws', () =>
      expect( () => pairs('+1 -> +|2;') )
        .toThrow('needs a list or group (such as [a b c] or &Name) next to it to count along, but found another relative target "+|2"') );

    test('a cycle beside a weighted list throws', () =>
      expect( () => pairs('[a 20% b 80%] -> +1;') )
        .toThrow('The relative target "+1" cannot be used next to a weighted list; remove the list weights') );

    test('a cycle along an undeclared group throws', () =>
      expect( () => pairs('&Nope -> +1;') ).toThrow('Unresolved group reference: &Nope') );

    test('a cycle along a list that repeats a state throws', () =>
      expect( () => pairs('[a b a] -> +1;') )
        .toThrow('The relative target "+1" counts along a list in which "a" appears more than once, so the state N steps along from it is ambiguous; list each state once') );

    test('a cycle along a diamond of nested groups throws', () =>
      expect( () => pairs('&X: [a]; &G: [&X b &X]; &G -> -1;') )
        .toThrow('The relative target "-1" counts along a list in which "a" appears more than once') );

    test('an offset past the safe integer range throws', () =>
      expect( () => pairs('[a b c] -> +9007199254740993;') )
        .toThrow('A relative target offset is too large to represent exactly; offsets must be at most 9007199254740991 steps') );

    test('the largest safe offset reduces exactly', () =>
      // 9007199254740991 % 3 === 1, so this is the same as +1
      expect( pairs('[a b c] -> +9007199254740991;') ).toEqual([ ['a','b'], ['b','c'], ['c','a'] ]) );

    test('the largest safe negative offset reduces exactly', () =>
      expect( pairs('[a b c] -> -9007199254740991;') ).toEqual([ ['a','c'], ['b','a'], ['c','b'] ]) );

    test('a relative target error points at its statement', () => {
      const src = 'x -> y;\n[a b] -> +1 -> c;',
            out = jssm.fslDiagnostics(src);
      expect(out).toHaveLength(1);
      expect(out[0].message).toMatch(/must be at the start or end of a transition chain/);
      expect(out[0].range.from).toBe(src.indexOf('['));
      expect(out[0].range.to).toBeGreaterThan(out[0].range.from);
    });

    test('every relative target error carries a source location', () => {
      for (const bad of [ 'a -> -1;', '[a 20% b 80%] -> +1;', '[a a] -> +1;', '[a b] -> +9007199254740993;' ]) {
        const src = `x -> y;\n${bad}`,
              out = jssm.fslDiagnostics(src);
        expect(out).toHaveLength(1);
        expect(out[0].range.from).toBe(8);
      }
    });

  });

  describe('group-anchored relative targets arbitrate like any group-sourced edge', () => {

    test('a state declaration overrides the reverse half of a two-way group cycle', () => {
      const m = jssm.sm`&G: [a b c]; &G 'next' <-> 'prev' +1; b 'prev' -> z;`;
      expect(m.list_exits('b')).toEqual(['c', 'z']);
      expect(m.list_transitions('b').exits).not.toContain('a');
    });

    test('a state declaration overrides the tutorial stripe form', () => {
      const m = jssm.sm`&S: [Solid Liquid Gas]; -|1 <= 'Cool' &S 'Heat' => +|1; Liquid 'Cool' -> Frozen;`;
      expect(m.list_exits('Liquid')).toEqual(['Gas', 'Frozen']);
    });

    test('a state declaration overrides a leading reverse-arrow group cycle', () => {
      const m = jssm.sm`&G: [a b c]; +1 <- 'go' &G; b 'go' -> z;`;
      expect(m.list_exits('b')).toEqual(['z']);
      expect(m.list_exits('a')).toEqual(['b']);
      expect(m.list_exits('c')).toEqual(['a']);
    });

    test('a later group declaration overrides the reverse half of a two-way group cycle, with a warning', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const m = jssm.sm`&G: [a b c]; &G 'next' <-> 'prev' +1; &G 'prev' -> z;`;
        expect(m.list_exits('a')).toEqual(['b', 'z']);
        expect(m.list_exits('b')).toEqual(['c', 'z']);
        expect(m.list_exits('c')).toEqual(['a', 'z']);
        expect(warn).toHaveBeenCalledTimes(3);
      } finally {
        warn.mockRestore();
      }
    });

    test('a nearer group beats a group cycle, in either declaration order', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        for (const m of [
          jssm.sm`&In: [a b]; &G: [&In c]; &G 'go' -> +1; &In 'go' -> z;`,
          jssm.sm`&In: [a b]; &In 'go' -> z; &G: [&In c]; &G 'go' -> +1;`
        ]) {
          expect(m.list_exits('a')).toEqual(['z']);
          expect(m.list_exits('b')).toEqual(['z']);
          expect(m.list_exits('c')).toEqual(['a']);
        }
      } finally {
        warn.mockRestore();
      }
    });

    test('a nearer group cycle beats an outer group declaration', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const m = jssm.sm`&In: [a b]; &G: [&In c]; &In 'go' -> +1; &G 'go' -> z;`;
        expect(m.list_exits('a')).toEqual(['b']);
        expect(m.list_exits('b')).toEqual(['a']);
        expect(m.list_exits('c')).toEqual(['z']);
      } finally {
        warn.mockRestore();
      }
    });

  });

  describe('compiled edge shapes', () => {

    test('a forced/legal two-way cycle builds full edges', () =>
      expect( jssm.sm`[a b c] <-~> +1;`.list_edges() ).toEqual([
        { from: 'a', to: 'b', kind: 'forced', forced_only: true,  main_path: false, after_time: undefined, action: undefined, probability: undefined, share: undefined },
        { from: 'b', to: 'a', kind: 'legal',  forced_only: false, main_path: false, after_time: undefined, action: undefined, probability: undefined, share: undefined },
        { from: 'b', to: 'c', kind: 'forced', forced_only: true,  main_path: false, after_time: undefined, action: undefined, probability: undefined, share: undefined },
        { from: 'c', to: 'b', kind: 'legal',  forced_only: false, main_path: false, after_time: undefined, action: undefined, probability: undefined, share: undefined },
        { from: 'c', to: 'a', kind: 'forced', forced_only: true,  main_path: false, after_time: undefined, action: undefined, probability: undefined, share: undefined },
        { from: 'a', to: 'c', kind: 'legal',  forced_only: false, main_path: false, after_time: undefined, action: undefined, probability: undefined, share: undefined }
      ]) );

    test('a main-path stripe builds full edges', () =>
      expect( jssm.sm`[a b c] 'go' => +|1;`.list_edges() ).toEqual([
        { from: 'a', to: 'b', kind: 'main', forced_only: false, main_path: true, after_time: undefined, action: 'go', probability: undefined, share: undefined },
        { from: 'b', to: 'c', kind: 'main', forced_only: false, main_path: true, after_time: undefined, action: 'go', probability: undefined, share: undefined }
      ]) );

  });


});

test('illegal fractional cycle throws', () => {
  expect( () => jssm.parse('[a b c] -> +2.5;') ).toThrow();
});
