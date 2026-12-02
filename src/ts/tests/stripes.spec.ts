
 

import { readFileSync } from 'node:fs';
import { join }         from 'node:path';

import * as jssm from '../jssm';





describe('stripe strategies', () => {



  const is_v = (str, v) =>
    // eslint-disable-next-line vitest/valid-title -- title is data-driven by design
    test(str, () =>
      expect( jssm.parse(str) ).toEqual(v)
    );



  describe('basic stripe', () => {
    is_v(
      '[a b c] -> +|1;',
      [{from: ['a','b','c'], key: 'transition', se: {kind: '->', to: {key: 'stripe', value: 1}}}]
    );
  });

  describe('negative stripe', () => {
    is_v(
      '[a b c] -> -|1;',
      [{from: ['a','b','c'], key: 'transition', se: {kind: '->', to: {key: 'stripe', value: -1}}}]
    );
  });

  describe('wide stripe', () => {
    is_v(
      '[a b c] -> +|2;',
      [{from: ['a','b','c'], key: 'transition', se: {kind: '->', to: {key: 'stripe', value: 2}}}]
    );
  });



  // Relative targets compile: a stripe joins each member of the
  // neighbouring list to the member N steps along it, without wrapping, so
  // members whose offset falls off either end get no edge
  // (StoneCypher/fsl#1933).

  const pairs = (fsl: string): Array<[string, string]> =>
    jssm.compile(jssm.parse(fsl)).transitions.map(t => [t.from, t.to] as [string, string]);

  describe('stripe compilation', () => {

    test('basic stripe does not wrap', () =>
      expect( pairs('[a b c] -> +|1;') ).toEqual([ ['a','b'], ['b','c'] ]) );

    test('negative stripe does not wrap', () =>
      expect( pairs('[a b c] -> -|1;') ).toEqual([ ['b','a'], ['c','b'] ]) );

    test('wide stripe', () =>
      expect( pairs('[a b c d] -> +|2;') ).toEqual([ ['a','c'], ['b','d'] ]) );

    test('a stripe wider than the list yields no edges', () =>
      expect( pairs('[a b c] -> +|3; x -> y;') ).toEqual([ ['x','y'] ]) );

    test('bidirectional stripe along a group links each neighbour', () => {
      const edges = jssm.compile(jssm.parse("&S: [Solid Liquid Gas]; -|1 <= 'Cool' &S 'Heat' => +|1;")).transitions
        .map(t => [t.from, t.to, t.action]);
      expect(edges).toEqual([
        ['Liquid', 'Solid',  'Cool'], ['Gas',    'Liquid', 'Cool'],
        ['Solid',  'Liquid', 'Heat'], ['Liquid', 'Gas',    'Heat']
      ]);
    });

    test('the extensive states of matter example strides Heat and Cool along its states', () => {
      const src   = readFileSync(join(__dirname, '..', '..', 'machines', 'extensive states of matter.fsl'), 'utf8'),
            m     = jssm.from(src),
            basic = ['Bose-Einstein condensate', 'Solid', 'Liquid', 'Gas', 'Plasma', 'Quark gluon plasma'],
            along = (action: string) => m.list_edges()
              .filter(e => e.action === action && basic.includes(e.from) && basic.includes(e.to))
              .map(e => [e.from, e.to, e.kind]);
      expect(m.state()).toBe('Solid');
      expect(along('Heat')).toEqual(basic.slice(0, -1).map((s, i) => [s, basic[i + 1], 'main']));
      expect(along('Cool')).toEqual(basic.slice(1).map((s, i) => [s, basic[i], 'main']));
    });

    test('a stripe in the middle of a chain throws', () =>
      expect( () => pairs('[a b] -> -|1 -> c;') )
        .toThrow('The relative target "-|1" must be at the start or end of a transition chain, next to a list') );

  });



  test('illegal fractional stripe throws', () => {

    expect( () =>
      jssm.parse('[a b c] -> +|2.5;')
    ).toThrow();

  });

});
