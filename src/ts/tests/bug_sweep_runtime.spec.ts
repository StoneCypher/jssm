import {
  sm, from, hook, hook_entry, post_hook_entry, transition, state, has_state, on, once,
  override, current_state_timeout, serialize, deserialize, set_val, vals,
  probable_exits_for, stochastic_summary, probabilistic_transition, statesIn, list_edges,
  style_for, JssmError
} from '../jssm';

const manual_timers = () => {
  const pending: Array<() => void> = [];
  return {
    pending,
    timeout_source       : (f: () => void, _a: number) => { pending.push(f); return pending.length; },
    clear_timeout_source : (h: number) => { pending[h - 1] = () => {}; },
  };
};

describe('B-M1 hook redirect is validated against the state table', () => {
  test('a redirect to a name that only a hook registration interned is rejected', () => {
    const m = sm`a -> b;`;
    hook_entry(m, 'Bb', () => true);                     // typo'd registration: legal, never fires
    hook(m, 'a', 'b', () => ({ pass: true, state: 'Bb' }));
    expect(() => transition(m, 'b')).toThrow(JssmError);
    expect(state(m)).toBe('a');
    expect(has_state(m, state(m))).toBe(true);
  });
});

describe('B-M2 override re-times the after timer', () => {
  test('the departed state\'s timer is cleared and the new state\'s is armed', () => {
    const t = manual_timers();
    const m = from('allows_override: true; a after 5s -> b; c -> b; c after 2s -> d;',
                   { timeout_source: t.timeout_source, clear_timeout_source: t.clear_timeout_source });
    override(m, 'c');
    expect(current_state_timeout(m)).toEqual(['d', 2000]);
    for (const f of t.pending) { f(); }
    expect(state(m)).toBe('d');
  });
});

describe('B-M3 once delivers at most once', () => {
  test('a re-entrant transition from another listener does not double-deliver', () => {
    const m = sm`a -> b -> c;`;
    on(m, 'transition', e => { if (e.to === 'b') { transition(m, 'c'); } });
    const calls: string[] = [];
    once(m, 'transition', e => { calls.push(`${e.from}->${e.to}`); });
    transition(m, 'b');
    expect(calls).toHaveLength(1);
  });
});

describe('B-M4 vals survive serialize/deserialize', () => {
  test('a changed val round-trips', () => {
    const src = 'val n : int default 0; a -> b;';
    const m = from(src);
    set_val(m, 'n', 5);
    expect(vals(deserialize(src, serialize(m)))).toEqual({ n: 5 });
  });
  test('a required val does not make deserialize throw', () => {
    const src = 'val token : string required; a -> b;';
    const m = from(src, { vals: { token: 'abc' } } as any);
    expect(vals(deserialize(src, serialize(m)))).toEqual({ token: 'abc' });
  });
});

describe('B-M5 every weighted edge joins the probabilistic pool', () => {
  test('parallel weighted action edges to one target all count', () => {
    const m = sm`a 'x' 10% -> b; a 'y' 80% -> b; a 'z' 10% -> c;`;
    expect(probable_exits_for(m, 'a')).toHaveLength(3);
    const s = stochastic_summary(m, { runs: 4000, seed: 7, max_steps: 1 });
    expect(s.edge_traversals.get('a→b')! / 4000).toBeGreaterThan(0.85);
  });
  test('a weighted list that repeats a target keeps both shares', () => {
    const m = sm`a -> [b 30% c 30% b 40%];`;
    const s = stochastic_summary(m, { runs: 4000, seed: 7, max_steps: 1 });
    expect(s.edge_traversals.get('a→b')! / 4000).toBeGreaterThan(0.65);
  });
});

describe('B-M6 overlapping sub-groups flatten to a set', () => {
  test('statesIn lists each member once', () => {
    expect(statesIn(sm`&x : [a b]; &y : [b c]; &u : [&x &y]; a -> b -> c;`, 'u')).toEqual(['a', 'b', 'c']);
  });
  test('a group target whose sub-groups overlap compiles', () => {
    expect(list_edges(sm`&x : [b c]; &y : [c d]; &u : [&x &y]; a -> &u;`).map(e => e.to)).toEqual(['b', 'c', 'd']);
  });
});

describe('B-M7 image is a legal key in every style block', () => {
  test('group, root and active_state blocks accept image', () => {
    expect(style_for(from('&g : [b]; a -> b; state &g : { image: "x.png"; };'), 'b').image).toBe('x.png');
    expect(style_for(from('a -> b; state : { image: "x.png"; };'), 'b').image).toBe('x.png');
    expect(style_for(from('a -> b; active_state : { image: "x.png"; };'), 'a').image).toBe('x.png');
  });
});

describe('B-M9 an after clause on a forced arrow fires', () => {
  test('a after 1s ~> b reaches b when the timer elapses', () => {
    const t = manual_timers();
    const m = from('a after 1s ~> b;', { timeout_source: t.timeout_source, clear_timeout_source: t.clear_timeout_source });
    for (const f of t.pending) { f(); }
    expect(state(m)).toBe('b');
  });
});

describe('B-M10 probabilistic_transition at a dead end', () => {
  test('returns false at a terminal state instead of throwing TypeError', () => {
    const m = sm`a -> b;`;
    transition(m, 'b');
    expect(probabilistic_transition(m)).toBe(false);
  });
});
