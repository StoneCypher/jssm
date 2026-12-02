
import * as jssm from '../jssm';
import { parse } from '../fsl_parser';



describe('val: boolean declaration', () => {

  test('declares and reads a boolean val with a default', () => {
    const m = jssm.from('val ok : boolean default true; a -> b;');
    expect( m.val('ok') ).toBe(true);
  });

  test('creating a boolean val does not throw', () => {
    expect( () => jssm.from('val ok : boolean default false; a -> b;') )
      .not.toThrow();
  });

  test('a non-boolean default throws', () => {
    expect( () => jssm.from('val ok : boolean default 5; a -> b;') )
      .toThrow(/expects boolean/);
  });

});



describe('val: int declaration', () => {

  test('declares and reads an int val', () => {
    const m = jssm.from('val n : int default 7; a -> b;');
    expect( m.val('n') ).toBe(7);
  });

  test('a non-integer default throws', () => {
    expect( () => jssm.from('val n : int default 1.5; a -> b;') )
      .toThrow(/expects an integer/);
  });

  test('an int val that is neither required, defaulted, nor supplied is rejected (non-null by default)', () => {
    expect( () => jssm.from('val n : int; a -> b;') )
      .toThrow(/has no value/);
  });

  test('an int val with no default may still be supplied at construction', () => {
    const m = jssm.from('val n : int; a -> b;', { vals: { n: 7 } });
    expect( m.val('n') ).toBe(7);
  });

});



describe('val: bounded int', () => {

  test('an in-range default is accepted', () => {
    const m = jssm.from('val n : int 0..3 default 2; a -> b;');
    expect( m.val('n') ).toBe(2);
  });

  test('a below-minimum default throws', () => {
    expect( () => jssm.from('val n : int 0..3 default -1; a -> b;') )
      .toThrow(/below the minimum 0/);
  });

  test('an above-maximum default throws', () => {
    expect( () => jssm.from('val n : int 0..3 default 9; a -> b;') )
      .toThrow(/above the maximum 3/);
  });

  test('negative bounds parse and validate', () => {
    const m = jssm.from('val n : int -5..-1 default -3; a -> b;');
    expect( m.val('n') ).toBe(-3);
  });

});



describe('val: string declaration', () => {

  test('declares and reads a string val', () => {
    const m = jssm.from('val note : string default "hello"; a -> b;');
    expect( m.val('note') ).toBe('hello');
  });

  test('a numeric default for a string val throws', () => {
    expect( () => jssm.from('val note : string default 5; a -> b;') )
      .toThrow(/expects string/);
  });

});



describe('val: enum declaration', () => {

  test('declares and reads an enum val', () => {
    const m = jssm.from('val tier : enum(free, pro, enterprise) default pro; a -> b;');
    expect( m.val('tier') ).toBe('pro');
  });

  test('a default outside the enum members throws', () => {
    expect( () => jssm.from('val tier : enum(free, pro) default gold; a -> b;') )
      .toThrow(/expects one of/);
  });

});



describe('val: unknown name', () => {

  test('val on an unknown name throws', () => {
    const m = jssm.from('val n : int default 0; a -> b;');
    expect( () => m.val('ghost') ).toThrow(/No such val "ghost"/);
  });

});



describe('val: required and supplied values', () => {

  test('a required val supplied via the vals option is accepted', () => {
    const m = jssm.from('val tier : enum(free, pro) required; a -> b;', { vals: { tier: 'pro' } });
    expect( m.val('tier') ).toBe('pro');
  });

  test('a required val with no supplied value throws', () => {
    expect( () => jssm.from('val tier : enum(free, pro) required; a -> b;') )
      .toThrow(/is required, but no value was supplied/);
  });

  test('declaring required and default together throws', () => {
    expect( () => jssm.from('val n : int default 0 required; a -> b;') )
      .toThrow(/required, but also has a default/);
  });

  test('supplying a value for an undeclared val throws', () => {
    expect( () => jssm.from('val n : int default 0; a -> b;', { vals: { nope: 1 } }) )
      .toThrow(/undeclared val "nope"/);
  });

  test('a supplied value is type-validated', () => {
    expect( () => jssm.from('val n : int 0..3 required; a -> b;', { vals: { n: 99 } }) )
      .toThrow(/above the maximum 3/);
  });

  test('a supplied value overrides the default', () => {
    const m = jssm.from('val n : int default 1; a -> b;', { vals: { n: 2 } });
    expect( m.val('n') ).toBe(2);
  });

});



describe('val: set_val mutation', () => {

  test('set_val updates the current value', () => {
    const m = jssm.from('val n : int default 0; a -> b;');
    m.set_val('n', 5);
    expect( m.val('n') ).toBe(5);
  });

  test('set_val type-validates the new value', () => {
    const m = jssm.from('val n : int 0..3 default 0; a -> b;');
    expect( () => m.set_val('n', 7) ).toThrow(/above the maximum 3/);
  });

  test('set_val on an unknown val throws', () => {
    const m = jssm.from('val n : int default 0; a -> b;');
    expect( () => m.set_val('ghost', 1) ).toThrow(/No such val "ghost"/);
  });

});



describe('val: accessors', () => {

  test('vals() returns every val and its value', () => {
    const m = jssm.from('val a : int default 1; val b : boolean default false; x -> y;');
    expect( m.vals() ).toEqual({ a: 1, b: false });
  });

  test('known_val reports declared and undeclared names', () => {
    const m = jssm.from('val a : int default 1; x -> y;');
    expect( m.known_val('a') ).toBe(true);
    expect( m.known_val('z') ).toBe(false);
  });

  test('known_vals lists declared names', () => {
    const m = jssm.from('val a : int default 1; val b : int default 2; x -> y;');
    expect( m.known_vals() ).toEqual(['a', 'b']);
  });

  test('val_type returns the declared type descriptor', () => {
    const m = jssm.from('val n : int 0..3 default 0; x -> y;');
    expect( m.val_type('n') ).toEqual({ kind: 'int', lo: 0, hi: 3 });
  });

  test('val_type on an unknown val throws', () => {
    const m = jssm.from('val n : int default 0; x -> y;');
    expect( () => m.val_type('ghost') ).toThrow(/No such val "ghost"/);
  });

});



describe('val: duplicate names', () => {

  test('redefining a val name throws', () => {
    expect( () => jssm.from('val n : int default 0; val n : int default 1; a -> b;') )
      .toThrow(/redefine val/);
  });

});



describe('val: val/property name collision (jssm#757)', () => {

  test('a val and a property sharing a name throws', () => {
    expect( () => jssm.from('val color : int default 0; property color default 1; a -> b;') )
      .toThrow(/val and a property cannot share the name/);
  });

});



// jssm#759: the hint a non-string value gets when it equals a quoted enum member
const escape_re = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
const hint_for  = (member: string, kind = 'number') =>
  new RegExp(escape_re(` (a ${kind}; enum members are strings, so quote it ("${member}"))`));



describe('val: numeric-looking enum members (jssm#759)', () => {

  test('an enum member that begins with a digit throws', () => {
    expect( () => jssm.from('val tier : enum(1, 2) default 1; a -> b;') )
      .toThrow(/must not begin with a digit/);
  });

  // the grammar parses an enum default as a string, like its members
  test('a number-looking enum default is rejected with quoting advice', () => {
    expect( () => jssm.from('val tier : enum("1", "2") default 1; a -> b;') )
      .toThrow('The enum default "1" looks like a number, but enum members are strings; quote it ("1")');
    expect( () => jssm.from('val tier : enum("1.5", "2") default -1.5 required; a -> b;') )
      .toThrow(/enum default "-1\.5" looks like a number/);
  });

  test('a non-bareword enum default never falls back to a number', () => {
    const msg_for = (src: string) => {
      try { jssm.from(src); } catch (error) { return (error as Error).message; }
      return 'no error';
    };
    expect( msg_for('val t : enum(Inf, x) default -Inf; a -> b;') )
      .toBe('The enum default "-Inf" is not a valid bareword; quote it ("-Inf")');
    expect( msg_for('val t : enum(Pi, x) default -Pi; a -> b;') ).toMatch(/"-Pi" is not a valid bareword; quote it \("-Pi"\)/);
    expect( msg_for('val t : enum("∞", x) default ∞; a -> b;') ).toMatch(/"∞" is not a valid bareword; quote it \("∞"\)/);
    expect( msg_for('val t : enum(x, y) default -∞; a -> b;') ).toMatch(/"-∞" is not a valid bareword/);
    expect( msg_for('val t : enum(x, y) default -x; a -> b;') ).toMatch(/"-x" is not a valid bareword/);
    expect( msg_for('val t : enum(x, y) default .5; a -> b;') ).toMatch(/"\.5" looks like a number/);
    expect( msg_for('val t : enum(x, y) default -Infinity; a -> b;') ).toMatch(/"-Infinity" looks like a number/);
  });

  test('a digit-leading non-number enum default says it must not begin with a digit', () => {
    expect( () => jssm.from('val t : enum(x, y) default 1abc; a -> b;') )
      .toThrow('The enum default "1abc" must not begin with a digit; quote it ("1abc")');
  });

  test('a rejected enum default stops before a touching comment', () => {
    expect( () => jssm.from('val t : enum(x, y) default 1/*x*/; a -> b;') ).toThrow(/quote it \("1"\)/);
    expect( () => jssm.from('val t : enum(x, y) default 1// hi\n; a -> b;') ).toThrow(/quote it \("1"\)/);
  });

  test('a missing enum default names the enum default as expected', () => {
    expect( () => jssm.from('val t : enum(x, y) default ; a -> b;') )
      .toThrow('Expected enum default but ";" found.');
  });

  test('a rejected enum default is located at its token', () => {
    const src = 'val t : enum(x, y) default -Inf; a -> b;';
    let loc: any;
    try { parse(src, {}); } catch (error) { loc = (error as any).location; }
    expect( src.slice(loc.start.offset, loc.end.offset) ).toBe('-Inf');
  });

  test('a commented enum default still parses', () => {
    expect( jssm.from('val t : enum(x, y) default /*c*/ y /*d*/; a -> b;').val('t') ).toBe('y');
  });

  test('a quoted numeric default matching a quoted member is accepted', () => {
    const m = jssm.from('val tier : enum("1", "2") default "1"; a -> b;');
    expect( m.val('tier') ).toBe('1');
  });

  test('a number-keyword enum default stays the member it is spelled as', () => {
    expect( jssm.from('val t : enum(Pi, Tau) default Pi; a -> b;').val('t') ).toBe('Pi');
    expect( jssm.from('val t : enum(e, E) default e; a -> b;').val('t') ).toBe('e');
    expect( jssm.from('val t : enum(Inf, NegInf) default NegInf; a -> b;').val('t') ).toBe('NegInf');
    expect( jssm.from('val t : enum(Epsilon, x) default Epsilon; a -> b;').val('t') ).toBe('Epsilon');
  });

  test('a boolean-keyword enum default stays the member it is spelled as', () => {
    expect( jssm.from('val t : enum(true, false) default true; a -> b;').val('t') ).toBe('true');
    expect( jssm.from('val t : enum("true", "false") default false; a -> b;').val('t') ).toBe('false');
  });

  test('an enum default outside the members still reports the plain mismatch', () => {
    let msg = '';
    try { jssm.from('val t : enum(Pi, Tau) default Phi; a -> b;'); } catch (error) { msg = (error as Error).message; }
    expect( msg ).toBe('val "t" expects one of [Pi, Tau], got "Phi"');
  });

  test('set_val with a number matching a quoted member says members are strings', () => {
    const m = jssm.from('val tier : enum("1", "2") default "1"; a -> b;');
    expect( () => m.set_val('tier', 2) ).toThrow(hint_for('2'));
  });

  test('a construction-time number matching a quoted member gets the hint', () => {
    expect( () => jssm.from('val tier : enum("1", "2") required; a -> b;', { vals: { tier: 1 } }) )
      .toThrow(/expects one of \[1, 2\], got 1 \(a number; enum members are strings, so quote it \("1"\)\)$/);
  });

  test('a number equal to a differently-spelled member names that member', () => {
    const m = jssm.from('val tier : enum("1.0", "1e3", "0x10", "x") default x; a -> b;');
    expect( () => m.set_val('tier', 1) ).toThrow(hint_for('1.0'));
    expect( () => m.set_val('tier', 1000) ).toThrow(hint_for('1e3'));
    expect( () => m.set_val('tier', 16) ).toThrow(hint_for('0x10'));
  });

  test('an exactly-spelled member wins over an earlier numerically-equal one', () => {
    const m = jssm.from('val tier : enum("1.0", "1") default "1"; a -> b;');
    expect( () => m.set_val('tier', 1) ).toThrow(hint_for('1'));
  });

  test('a number keyword member gets the hint for its number', () => {
    const m = jssm.from('val tier : enum(Infinity, x) default x; a -> b;');
    expect( () => m.set_val('tier', Infinity) ).toThrow(hint_for('Infinity'));
  });

  test('negative zero matches a "0" member', () => {
    const m = jssm.from('val tier : enum("0", "1") default "0"; a -> b;');
    expect( () => m.set_val('tier', -0) ).toThrow(hint_for('0'));
  });

  test('an empty or blank member does not match zero', () => {
    const m = jssm.from('val tier : enum("", " ", "x") default x; a -> b;');
    expect( () => m.set_val('tier', 0) ).toThrow(/got 0 \(at /);
  });

  test('an enum default with no closing quote says so', () => {
    expect( () => jssm.from('val t : enum(x, y) default "x; a -> b;') )
      .toThrow(/The enum default "x has no closing quote; close it \("x"\)/);
  });

  test('an enum default string with a bad escape says so, not "no closing quote"', () => {
    expect( () => jssm.from(String.raw`val t : enum(x, y) default "a\qb"; a -> b;`) )
      .toThrow(/has an invalid or unfinished escape; valid escapes are/);
    expect( () => jssm.from(String.raw`val t : enum(x, y) default "a\"; a -> b;`) )
      .toThrow(/has an invalid or unfinished escape/);
    // a valid escape in an unterminated string is still "no closing quote"
    expect( () => jssm.from(String.raw`val t : enum(x, y) default "a\nb; a -> b;`) )
      .toThrow(/has no closing quote/);
  });

  test('a single-quoted enum default keeps its spaces and escapes inner quotes', () => {
    expect( () => jssm.from("val t : enum(x, y) default 'hello world'; a -> b;") )
      .toThrow(/write "hello world"/);
    expect( () => jssm.from("val t : enum(x, y) default 'a\"b'; a -> b;") )
      .toThrow(/write "a\\"b"/);
  });

  test('a single-quoted enum default is told to use double quotes', () => {
    expect( () => jssm.from("val t : enum(x, y) default 'x'; a -> b;") )
      .toThrow(/The enum default 'x' uses single quotes, but FSL strings use double quotes; write "x"/);
  });

  test('a boolean matching a member gets the boolean hint', () => {
    const m = jssm.from('val t : enum(true, false) default true; a -> b;');
    expect( () => m.set_val('t', true) ).toThrow(hint_for('true', 'boolean'));
  });

  test('a bigint is rendered without crashing, and gets the hint on a match', () => {
    const m = jssm.from('val tier : enum("1", "2") default "1"; a -> b;');
    expect( () => m.set_val('tier', 2n) ).toThrow(hint_for('2', 'bigint'));
    expect( () => m.set_val('tier', 2n) ).toThrow(/got 2n \(a bigint;/);
    expect( () => m.set_val('tier', 3n) ).toThrow(/got 3n \(at /);
  });

  test('a number matching no member gets no quoting hint', () => {
    const m = jssm.from('val tier : enum("1", "2") default "1"; a -> b;');
    expect( () => m.set_val('tier', 3) ).toThrow(/expects one of \[1, 2\], got 3 \(at /);
  });

  test('a non-finite number is rendered as itself, not null', () => {
    const m = jssm.from('val tier : enum("1", "2") default "1"; a -> b;');
    expect( () => m.set_val('tier', NaN) ).toThrow(/got NaN \(at /);
    expect( () => m.set_val('tier', Infinity) ).toThrow(/got Infinity \(at /);
  });

  test('a bigint is rendered without crashing for every val type', () => {
    const m = jssm.from('val f : boolean default true; val s : string default "x"; val n : int default 1; a -> b;');
    expect( () => m.set_val('f', 1n) ).toThrow(/expects boolean, got 1n \(at /);
    expect( () => m.set_val('s', 1n) ).toThrow(/expects string, got 1n \(at /);
    expect( () => m.set_val('n', 1n) ).toThrow(/expects an integer, got 1n \(at /);
  });

  test('a non-number mismatch keeps its JSON rendering', () => {
    const m = jssm.from('val tier : enum("1", "2") default "1"; a -> b;');
    expect( () => m.set_val('tier', '3') ).toThrow(/got "3" \(at /);
  });

});
