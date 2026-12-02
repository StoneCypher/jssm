
/*******
 *
 *  The groups family: the overlapping-state-group membership queries —
 *  `isIn`, `groupsOf`, `groups`, `statesIn` — over the tables the compiler
 *  carries into the machine (`_group_registry`, `_group_order`,
 *  `_state_to_groups`).  Every function takes the machine as its first
 *  argument and reads its fields directly; the `Machine` class methods of the
 *  same names are one-line delegates onto these.
 *
 *  `groups_by_depth` (formerly the class's `#groups_by_depth`) is exported
 *  for the style family's config cascade and is not part of the barrel.
 *
 */

import type { Machine } from './machine.js';

import { JssmError } from '../jssm_error.js';

import type { JssmGroupRegistry } from '../jssm_types.js';
import { transitive_members } from '../jssm_compiler.js';

import { state } from './query.js';

type StateType = string;





/********
 *
 *  Reports whether the machine's CURRENT state is a transitive member of a
 *  named group.  Membership is deep: a state counts as in `groupName` if it
 *  belongs to that group directly, or via any nested (`&child`) or spread
 *  (`...&child`) sub-group, at any depth.  An undeclared group simply has no
 *  members, so this returns `false` rather than throwing.
 *
 *  @example
 *  import { sm, act, isIn } from 'jssm';
 *
 *  const m = sm`&busy : [working]; idle 'go' -> working;`;
 *  // the current state is 'idle':
 *  isIn(m, 'busy');     // => false
 *  act(m, 'go');
 *  // the current state is now 'working':
 *  isIn(m, 'busy');     // => true
 *  // an undeclared group has no members:
 *  isIn(m, 'nonesuch'); // => false
 *
 *  @typeParam mDT The type of the machine data member; usually omitted
 *
 *  @param m The machine whose current state is tested.
 *
 *  @param groupName The group to test the current state against.
 *
 *  @returns `true` if the current state is a transitive member of `groupName`.
 *
 *  @see groupsOf
 *  @see statesIn
 *
 */

export function isIn<mDT>(m: Machine<mDT>, groupName: string): boolean {
  // read the membership set directly: groupsOf's defensive copy is for
  // callers that keep the Set, and a bare .has() never escapes it
  const containing: Set<string> | undefined = m._state_to_groups.get(state(m));
  return (containing !== undefined) && containing.has(groupName);
}





/********
 *
 *  Lists every group that transitively contains a given state.  Membership is
 *  deep — direct, nested, and spread sub-group containment all count — and the
 *  result is the precomputed inverse-index entry for the state, so the lookup
 *  is constant-time.  A state that belongs to no group (or a state name that
 *  appears in no group) yields an empty `Set`.
 *
 *  @example
 *  import { sm, groupsOf } from 'jssm';
 *
 *  const m = sm`&inner : [a]; &outer : [&inner b]; a -> b;`;
 *  // deep: a is in &outer through &inner
 *  groupsOf(m, 'a');     // => new Set(['inner', 'outer'])
 *  groupsOf(m, 'b');     // => new Set(['outer'])
 *  // z is in no group
 *  groupsOf(m, 'z');     // => new Set()
 *
 *  @typeParam mDT The type of the machine data member; usually omitted
 *
 *  @param m The machine whose group index is read.
 *
 *  @param state The state whose containing groups are wanted.
 *
 *  @returns A `Set` of every group name transitively containing `state`;
 *  empty when `state` belongs to no group.
 *
 *  @see isIn
 *  @see groups
 *
 */

export function groupsOf<mDT>(m: Machine<mDT>, state: StateType): Set<string> {
  return new Set(m._state_to_groups.get(state));
}





/********
 *
 *  Lists all declared group names, in source declaration order.  The order
 *  matches the order the `&group : [ … ];` declarations appear in the FSL, and
 *  is the same order used to break depth-specificity ties in the config
 *  cascade.  Machines that declare no groups return an empty array.
 *
 *  @example
 *  import { sm, groups } from 'jssm';
 *
 *  const m = sm`&first : [a]; &second : [b]; a -> b;`;
 *  groups(m);  // => [ 'first', 'second' ]
 *
 *  @typeParam mDT The type of the machine data member; usually omitted
 *
 *  @param m The machine whose declared groups are listed.
 *
 *  @returns The declared group names, in declaration order.
 *
 *  @see groupsOf
 *  @see statesIn
 *
 */

export function groups<mDT>(m: Machine<mDT>): string[] {
  return [ ...m._group_order ];
}





/********
 *
 *  Lists every state that is a transitive member of a named group — the
 *  flattened membership of the group, descending through nested and spread
 *  sub-groups, in member-declaration order.
 *
 *  @example
 *  import { sm, statesIn } from 'jssm';
 *
 *  const m = sm`&inner : [a b]; &outer : [&inner c]; a -> b -> c;`;
 *  statesIn(m, 'outer');  // => [ 'a', 'b', 'c' ]
 *  statesIn(m, 'inner');  // => [ 'a', 'b' ]
 *
 *  @typeParam mDT The type of the machine data member; usually omitted
 *
 *  @param m The machine whose group registry is read.
 *
 *  @param groupName The group whose transitive member states are wanted.
 *
 *  @returns The transitive member states of `groupName`, in declaration order.
 *
 *  @throws {JssmError} If `groupName` is not a declared group.
 *
 *  @see groups
 *  @see groupsOf
 *
 */

export function statesIn<mDT>(m: Machine<mDT>, groupName: string): Array<StateType> {
  if (!(m._group_registry.has(groupName))) {
    throw new JssmError(m, `No such group ${JSON.stringify(groupName)}`);
  }
  return transitive_members(m._group_registry, groupName, new Map());
}





/********
 *
 *  Orders the groups a state belongs to by nesting depth for the config
 *  cascade — outermost first, innermost last — so that, folded in order,
 *  the innermost (nearest / smallest {@link membership_distance}) group's
 *  metadata wins.  Equal-distance groups are ordered by group declaration
 *  order, so a later-declared group of the same depth wins the tie.
 *
 *  Concretely: groups are sorted by descending membership distance (largest
 *  distance applied first / wins least), and for equal distances by
 *  ascending declaration index (later index applied last / wins most).
 *
 *  Exported for the style family's `compose_state_config`; not part of the
 *  `jssm` barrel.
 *
 *  @param m The machine whose group registry and declaration order are read.
 *
 *  @param state The state whose containing groups are being ordered.
 *
 *  @returns The containing group names, ordered for outer→inner folding
 *  (the last entry wins).
 *
 *  @internal
 *
 */

/** A registry's membership split for depth queries: direct state members as a
 *  Set, sub-group references in declaration order, and each group's position
 *  in declaration order. @internal */
type GroupShape = {
  direct : Map<string, Set<string>>,
  subs   : Map<string, string[]>,
  order  : Map<string, number>
};

// Keyed by the registry object itself: a machine's registry is fixed after
// construction, and a WeakMap needs no machine field or invalidation.
const group_shapes: WeakMap<JssmGroupRegistry, GroupShape> = new WeakMap();

function group_shape(registry: JssmGroupRegistry): GroupShape {
  let shape: GroupShape | undefined = group_shapes.get(registry);
  if (shape === undefined) {
    shape = { direct: new Map(), subs: new Map(), order: new Map() };
    for (const [group, members] of registry) {
      const direct: Set<string> = new Set(), subs: string[] = [];
      for (const member of members) {
        if (member.kind === 'state') { direct.add(member.name); } else { subs.push(member.name); }
      }
      shape.direct.set(group, direct);
      shape.subs.set(group, subs);
      shape.order.set(group, shape.order.size);
    }
    group_shapes.set(registry, shape);
  }
  return shape;
}

/** membership_distance over a GroupShape: the same level-by-level BFS from
 *  `group`, answering "does this group list the state directly?" with a Set
 *  probe instead of scanning every state member. @internal */
function shape_distance(shape: GroupShape, state: StateType, group: string): number {
  const visited: Set<string> = new Set([group]);
  let frontier: string[] = [group];
  let hops = 0;
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const g of frontier) {
      if (shape.direct.get(g)?.has(state)) { return hops + 1; }
      const subs = shape.subs.get(g) ?? [];
      for (const sub of subs) {
        // eslint-disable-next-line unicorn/prefer-continue -- a continue here trips no-break-in-nested-loop; the guard is one statement
        if (!visited.has(sub)) { visited.add(sub); next.push(sub); }
      }
    }
    frontier = next;
    hops += 1;
  }
  return Infinity;
}

export function groups_by_depth<mDT>(m: Machine<mDT>, state: StateType): string[] {

  const containing: string[] = [ ...groupsOf(m, state) ];

  if (containing.length < 2) { return containing; }

  // each group's depth is computed once up front rather than twice per
  // comparison; the comparator's results are unchanged, so the order is too
  const shape: GroupShape = group_shape(m._group_registry);
  const depth: Map<string, number> = new Map();
  for (const g of containing) { depth.set(g, shape_distance(shape, state, g)); }

  return containing.sort((ga: string, gb: string): number => {

    const da: number = depth.get(ga),
          db: number = depth.get(gb);

    // Larger distance (more "outer") sorts earlier so it is applied first and
    // overridden by nearer groups.
    if (da !== db) { return db - da; }

    // Equal depth: earlier-declared group sorts earlier (applied first), so
    // the later-declared group of the same depth wins the tie.
    return m._group_order.indexOf(ga) - m._group_order.indexOf(gb);

  });

}
