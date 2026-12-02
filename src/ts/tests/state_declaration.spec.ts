
 

import * as jssm from '../compat';

const sm = jssm.sm;





describe("doesn't throw", () => {

  test('with no attributes', () =>
    expect(() => { const _foo = sm`state c: {}; a -> b;`; })
      .not.toThrow() );

  test('with just whitespace', () =>
    expect(() => { const _foo = sm`state c: { }; a -> b;`; })
      .not.toThrow() );

  test('with just node color', () =>
    expect(() => { const _foo = sm`state c: { color: red; }; a -> b;`; })
      .not.toThrow() );

});





describe('can read declaration', () => {

  const mach0 = sm`state c: { }; a -> b;`,
        mach1 = sm`state c: { color: red; }; a -> b;`,
        mach2 = sm`state c: { color: red; shape: circle; }; a -> b;`;

  test.todo('Incomplete test prototypes in state_declaration');

  // const machT = sm`c: { color: red; }; d: { shape: circle; }; a -> b;`;

  // const machP = sm`
  //   c: { shape: circle; color: red; };
  //   d: { shape: circle; color: red; };
  //   a -> b;
  // `;


  describe('of w/ nothing', () => {
    const decls = mach0.state_declarations();
    describe('through .state_declarations/0 w nothing', () => {

      test('yielding map', () =>
        expect( decls instanceof Map ).toBe(true) );

      test('list having size 1', () =>
        expect( decls.size ).toBe(1) );

      test('props having length 0', () =>
        expect( decls.get('c').declarations.length ).toBe(0) );

    });
  });


  describe('of just w/ color', () => {
    const decls = mach1.state_declarations();
    describe('through .state_declarations/0 just state color', () => {

      test('yielding map', () =>
        expect(decls instanceof Map ).toBe(true) );

      test('list having size 1', () =>
        expect(decls.size).toBe(1) );

      test('props having length 1', () =>
        expect(decls.get('c').declarations.length ).toBe(1) );

      // todo whargarbl check the actual members comeback
    });

    test('through .state_declaration/1',  () =>
      expect(mach1.state_declaration('c').declarations[0].value )
        .toBe('#ff0000ff') );

  });


  describe('of w/ color, shape', () => {

    test('through .state_declaration/1 red hex-8', () =>
      expect(mach2.state_declaration('c').declarations[0].value )
        .toBe('#ff0000ff') );

    test('through .state_declaration/1 circle', () =>
      expect(mach2.state_declaration('c').declarations[1].value )
        .toBe('circle') );

    test('through .state_declarations/0 size', () =>
      expect(mach2.state_declarations().size )
        .toBe(1) );

    test.todo('Re-enable once state_declarations/0 exposes type 3');

    test('through .state_declarations/0 declarations length', () =>
      expect(mach2.state_declarations().get('c').declarations.length )
        .toBe(2) );

  });

test.todo('Not sure why these were commented out tbh');

/*
  describe('of w/ color on c, shape on d', () => {

    test('through .state_declaration/1', () =>
      expect(machT.state_declaration('c') )
        .toBe('left') );

    test('through .state_declaration/1', () =>
      expect(machT.state_declaration('d') )
        .toBe('left') );

    test('through .state_declarations/0', () =>
      expect(machT.state_declarations() )
        .toBe('left') );

  });


  describe('of w/ color, shape on each c and d', () => {

    test('through .state_declaration/1', () =>
      expect(machP.state_declaration('c') )
        .toBe('left') );

    test('through .state_declaration/1', () =>
      expect(machP.state_declaration('d') )
        .toBe('left') );

    test('through .state_declarations/0', () =>
      expect(machP.state_declarations() )
        .toBe('left') );

  });
*/
});





describe('error catchery', () => {

  // fsl#1985: repeated declarations of one state merge (later wins) rather
  // than throw; see state_declaration_list.spec.ts for the merge contract.
  test('repeated declaration merges', () => {
    const mach1 = sm`state c: { color: red; }; state c: { color: blue; shape: circle; }; a -> b;`;
    expect( mach1.state_declaration('c').color ).toBe('#0000ffff');
    expect( mach1.state_declaration('c').shape ).toBe('circle');
  });


  describe('unknown state property', () => {

    const prestate = {
      "start_states":["b"],
      "transitions":[{"from":"b","to":"c","kind":"legal","forced_only":false,"main_path":false}],
      "state_declaration":[{"state":"a","declarations":[{"key":"urgle bergle","value":"circle"}]}]};

    test('throws', () =>
      expect( () => { const _m0 = new jssm.Machine(prestate as any); } )
        .toThrow() );

  });


  test('transfer state properties throws on unknown key', () =>
    expect( () => { jssm.transfer_state_properties({declarations: [{key: 'agsrhdtjfy', value: 'seven'}]} as any); } )
      .toThrow()
  );

  test('Declaring the same state twice merges into one declaration', () => {
    const mach0 = sm`state c: { }; state c: { }; a -> b;`;
    expect( mach0.state_declarations().size ).toBe(1);
    expect( mach0.state_declaration('c').declarations ).toEqual([]);
  });

  test('Labelling the same state twice still throws', () =>
    expect( () => { const _mach0 = sm`state c: { label: "x"; }; state c: { label: "y"; }; a -> b;`; } )
      .toThrow(/may only have one state-label/)
  );

  test('Cannot generate an existing state', () =>
    expect( () => {
      const errM = sm`a->c;state c:{};`;
      const errR = errM._new_state({name:'c'} as any);
    } )
      .toThrow()
  );

  test('Cannot generate an empty state name as string', () =>
    expect( () => {
      const errM = sm`state "":{};`;
    } )
      .toThrow()
  );

  describe('Image state declaration property', () => {

    test('Parsing state with image doesn\'t throw', () => {
      expect(() => { const _foo = sm`state Foo: { image: "icon.png"; }; a -> b;`; })
        .not.toThrow();
    });

    test('state_declaration has image property', () => {
      const mach = sm`state Foo: { image: "icon.png"; }; Foo -> b;`;
      expect(mach.state_declaration('Foo')?.image).toBe('icon.png');
    });

    test('style_for includes image property', () => {
      const mach = sm`state Foo: { image: "icon.png"; }; Foo -> b;`;
      expect(mach.style_for('Foo').image).toBe('icon.png');
    });

    test('state without image returns undefined for declaration', () => {
      const mach = sm`state Foo: { color: red; }; Foo -> b;`;
      expect(mach.state_declaration('Foo')?.image).toBeUndefined();
    });

    test('state without image returns undefined for style_for', () => {
      const mach = sm`Foo -> b;`;
      expect(mach.style_for('Foo').image).toBeUndefined();
    });

    test('image works alongside other properties', () => {
      const mach = sm`state Foo: { image: "hero.png"; shape: circle; color: red; }; Foo -> b;`;
      expect(mach.state_declaration('Foo')?.image).toBe('hero.png');
      expect(mach.state_declaration('Foo')?.shape).toBe('circle');
      expect(mach.state_declaration('Foo')?.color).toBe('#ff0000ff');
    });

    test('image with URL path', () => {
      const mach = sm`state Foo: { image: "https://example.com/icon.png"; }; Foo -> b;`;
      expect(mach.state_declaration('Foo')?.image).toBe('https://example.com/icon.png');
    });

  });


  describe('Cannot generate an empty state name as datastructure', () => {

    const prestate = {
      "start_states":["b"],
      "transitions":[{"from":"b","to":"c","kind":"legal","forced_only":false,"main_path":false}],
      "state_declaration":[{"state":""}]
    };

    test('throws', () =>
      expect( () => { const _m0 = new jssm.Machine(prestate as any); } )
        .toThrow() );

  });

});
