
import { sm, compile, parse } from '../jssm';

import { test_range_with, atom_skips, bareword_ok, quoted } from './unicode.uspec-driver';





// The subject of a `state <name>: { ... };` declaration is a Label.  This is
// a different parse path from a state name appearing in a transition, so it
// gets its own sweep.  Verified at the parse-AST level: the declaration
// becomes `{ key: 'state_declaration', name, value }`.

const state_decl_test = (idx: number): boolean => {

  const cp = String.fromCodePoint(idx);

  if (atom_skips.includes(cp)) { return true; }

  let ast;

  if (bareword_ok(cp)) {

    try {
      ast = parse(`state ${cp}: { color: red; };`);
    } catch {
      throw new Error(`Bareword broke on ${idx} "${cp}"`);
    }

  } else {

    // not an identifier character: the bareword form must be rejected, and
    // the quoted form must work everywhere the bareword used to
    expect(() => parse(`state ${cp}: { color: red; };`)).toThrow();

    const q = quoted(cp);

    try {
      ast = parse(`state ${q}: { color: red; };`);
    } catch {
      throw new Error(`Quoted form broke on ${idx} ${q}`);
    }

  }

  expect( ast[0].key  ).toBe('state_declaration');
  expect( ast[0].name ).toBe(cp);

  // fsl#1985: the same name as a member of a comma-separated subject list,
  // both first (tight against the comma) and last (tight against the colon).
  const member = bareword_ok(cp) ? cp : quoted(cp);
  let list_ast;

  try {
    list_ast = parse(`state ${member},z,${member}: { color: red; };`);
  } catch {
    throw new Error(`Comma-list form broke on ${idx} ${member}`);
  }

  expect( list_ast.map((n: { name: string }) => n.name) ).toEqual([cp, 'z', cp]);

  return true;

};





describe('Characters as state-declaration subject names', () => {
  test_range_with(1, state_decl_test);
});
