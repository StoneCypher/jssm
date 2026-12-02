# AGENTS.md

Working notes for coding agents (Claude Code, Codex, Cursor, Copilot, …) in
the jssm repository, following the [agentsmd.net](https://agentsmd.net)
convention.  Read it at the start of every session.  `CLAUDE.md` carries the
maintainer's release-coupling notes; read it too.  For CI job shape, the
workflow file is the source of truth over either document.  Keep this file
true: if you change a script, a gate, or a path named here, update this file
in the same change.

jssm is a TypeScript finite-state-machine library, its language FSL, a
visualizer, web components, and a CLI.  Issues are tracked in
`StoneCypher/fsl`; the code lives here.



## Layout

- `src/ts/` — library source.  `fsl_parser.peg` is the FSL grammar;
  `machine/` holds the `Machine` class and the bare-function families;
  `jssm.ts` is the barrel; `compat.ts` is the `jssm/compat` entry;
  `wc/` web components; `cm6/` the CodeMirror language; `cli/` the CLI.
- `src/ts/tests/` — specs (`*.spec.ts`), property tests (`*.stoch.ts`),
  unicode sweeps (`*.uspec.ts`), kitchen-sink dragons (`*.maximal.ts`).
  More specs live in `src/ts/wc/tests/`, `src/ts/cm6/tests/`,
  `src/ts/language_service/tests/`, `src/buildjs/tests/` and
  `src/scripts/tests/`; `src/ts/e2e/` is Playwright, not vitest.
- `src/buildjs/` — build and CI scripts.  `src/scripts/` — release,
  benchmark and teaching-surface tooling.
- `src/help/` — tutorial pages; `src/data/teaching-surface.json` — the
  manifest classifying every language/API/CLI unit for teaching.
- `packages/*` — npm workspaces (`jssm-viz`, `jssm-fence`, `jssm-cli`,
  `jssm-commonjs`, `jssm-iife`, `jssm-verify`), versioned in lockstep with
  the root package.
- `notes/` — design notes and plans; not shipped, not linted, not tested.
- `src/fsl.tools/AGENTS.md` — instructions for the cookbook site.  Under
  `src/fsl.tools/`, that nearer file takes precedence over this one.



## Generated files: edit the source, not the output

| Output                                    | Edit instead                           | Regenerate with             |
|-------------------------------------------|----------------------------------------|-----------------------------|
| `src/ts/fsl_parser.ts`                    | `src/ts/fsl_parser.peg`                | `npm run peg`               |
| `src/ts/version.ts`                       | `package.json` `version`               | `npm run makever`           |
| `src/ts/wc/generated/fsl_docs_content.ts` | `src/help/**`, the teaching manifest   | `npm run make_help_content` |
| `dist/grammars/fsl.tmLanguage.json`       | `src/buildjs/build_fsl_tmlanguage.cjs` | `npm run make_grammar`      |
| `dist/**`, `packages/*/dist/**`, root `*.d.ts` / `*.d.cts`, `custom-elements.json` | `src/ts/**` | `npm run make`  |
| `README.md`                               | `src/md/README_base.md`                | release build only          |
| `CHANGELOG*.md`, `src/doc_md/CHANGELOG*.md` | commit messages                      | release build only          |
| `src/generated_docs/perf_*`               | `perf_results` data branch             | release build only          |
| `src/ts/tests/generated/*.docex.ts` (untracked) | `@example` blocks                | `npm run make_doctests`     |

- A grammar change is two artifacts: commit the `.peg` edit **and** the
  regenerated `src/ts/fsl_parser.ts`.  `npm run peg` on an unchanged grammar
  leaves the tree clean, so a diff there means the grammar really moved.
- `README.md` and the changelogs need the full release build (coverage
  metrics, cloc report, `better_git_changelog`); never hand-edit them.
- `npm run makever` (and so `npm run prep`) always rewrites `build_time` in
  `src/ts/version.ts`.  Don't commit that churn: `git checkout -- src/ts/version.ts`.



## Build

- `npm run make` — the fast profile of `src/buildjs/run_build.cjs` (profiles
  live in `build.config.json`): clean, peg, tsc, `typecheck_tests`, every
  rollup bundle and minify.  It deletes and rewrites `dist/` and the
  generated sources.
- `npm run build` — the release profile: everything, including site, docs,
  changelog, cloc, and README.  Slow, and it rewrites a great many tracked
  files.  This is the maintainer's release step, not a development loop.
- `npm run prep` — just makever + peg + help content; enough for the specs
  that run against `src/ts` directly.
- Feature commits carry **sources only**.  Rebuilt `dist/`, `packages/*/dist`,
  `README.md` and changelogs land in the maintainer's `build(release): …`
  commit.  Leave them out of your diff unless you were asked to cut a release.
  To drop `make` churn you did not mean to commit:

  ```sh
  git checkout -- dist ':(exclude)dist/grammars/fsl.tmLanguage.json' ':(glob)packages/*/dist/**' ':(glob)*.d.ts' ':(glob)*.d.cts' custom-elements.json src/ts/version.ts
  ```

- **Exception:** `dist/grammars/fsl.tmLanguage.json` must match its generator
  (`src/buildjs/tests/fsl_tmlanguage.spec.ts` fails otherwise).  If you change
  `build_fsl_tmlanguage.cjs`, run `npm run make_grammar` and commit the
  artifact with it.



## Test

- `npm test` = `npm run make && npm run vitest`, and `npm run vitest` =
  `vitest-stoch && vitest-spec && vitest-docs`.
- **Coverage is gated at 100%** (branches, functions, lines, statements) over
  `src/ts/**` in `vitest.spec.config.ts` only (the parser, the renderer
  modules and test dirs are excluded there; the other suites have no floor).
  New code needs specs that cover every branch, or the full run fails.
- One file, for a fast loop — switch coverage off, or the spec config's 100%
  thresholds fail a partial run even when every test passes:

  ```sh
  npx vitest run --config vitest.spec.config.ts --coverage.enabled=false src/ts/tests/bareword_charset.spec.ts
  npx vitest run --config vitest.stoch.config.ts --coverage.enabled=false src/ts/tests/bareword_charset.stoch.ts
  ```

- Some specs (in `src/ts/tests/` and `src/buildjs/tests/`) read built
  bundles under `dist/` or `packages/*/dist/` (packaging, bundle
  boundaries); they need a prior `npm run make`, and skip or relax when
  the bundles are absent.
- `@example` blocks in the doctest entry points (`ENTRY_POINTS` in
  `src/buildjs/extract_examples.cjs`) are executed by `npm run vitest-docs`.
  Each example needs an `expect(...)` or a `// =>` result marker, or its
  generated test fails on purpose.
- Other suites: `npm run vitest-dragon` (runs on every PR and push),
  `npm run vitest-unicode-*` (one script per slice; CI runs each on pushes to
  `main` only; `vitest-unicode-full-slow` runs them all — slow).
- `npm run typecheck_tests` type-checks the test sources
  (`tsconfig.test.json`); `make` and `make_ci` also run it.



## Lint

- `npm run eslint` lints `src/ts` and `src/buildjs` only (`eslint.config.mjs`:
  unicorn, functional, jsdoc, regexp, promise, n, …).  For errors only:
  `npx eslint --quiet src/ts src/buildjs`.  The lint stack needs Node ≥ 22
  (CI's Node 20 leg skips vet for that reason).
- `npm run vet` = eslint + `npm run audit`.  The audit counts TODO/FIXME-style
  markers and is report-only.
- House style documents functions with JSDoc and runnable `@example` blocks
  (see "Test" for how those examples are executed).



## CI (`.github/workflows/nodejs.yml`)

- **Pull requests:** `test-pr` (`npm run ci_test` = vet + `make_ci` + vitest,
  including the 100% gate), `e2e` (Playwright via `npm run e2e`), `dragon`,
  and `commitlint` over the PR's commit range.  (`detect-fullbuild` looks for
  `#fullbuild` in the head commit message to opt a PR into the push matrix,
  but on PR events it reads the synthetic merge commit, so don't rely on it.)
- **Every push, any branch:** `test-main-matrix`, `test-main-full`
  (`npm run build`, `attw`, `decl_parity`), `dragon`, and
  `verify-version-bump`.
- **Pushes to `main` only:** the unicode suites, `benchmark`, `deploy-docs`,
  and `release` (npm publish of the root and every workspace, plus a tag).
  Every push to `main` is a release — see `CLAUDE.md`.



## Commits, versions, PRs

- Conventional Commits, enforced by `commitlint.config.mjs`
  (config-conventional; header ≤ 210 characters; any subject case).  The
  changelog is generated from these subjects, so the type and scope matter.
  House style: `type(scope): prose subject`, e.g. `fix(parser): …`,
  `test(grammar): …`, `docs(v6): …`; mark breaking changes `type(scope)!: …`.
- Avoid starting a body line with `word:`: commitlint reads it as a footer
  and warns (`footer-leading-blank`).
- Branch names follow `type_YY-MM-DD_short-slug`
  (e.g. `feat_26-09-13_bare-functions-api`).
- **Never hand-edit `version`.**  `verify-version-bump` requires every pushed
  version to exceed the published one, with all `packages/*` in lockstep.
  On a branch off `main`, an unbumped push fails it; that is expected — the
  maintainer bumps via `/sc-commit` before merge (see `CLAUDE.md`), and
  `makever` propagates the root version into the workspace manifests.  Don't
  bump to turn it green; leave the version alone unless told to bump it.
- Batch trivial changes (typos, notes) into a PR with real content: on
  `main`, even a docs-only merge publishes a new npm version.
- `main` is PR-only.  Long-lived integration lines (`release_YY-MM-DD_*`)
  exist; target the branch you were asked to.



## FSL and v6 gotchas

- **Barewords are identifier-like in v6.**  First character `\p{L}`, `\p{Nl}`
  or `_`; continuation adds `\p{Mn}`, `\p{Mc}`, `\p{Nd}`, `\p{Pc}`.
  Anything else — dash, dot, colon, `+ & # @ $ ^ * ! ?`, a leading digit —
  must be a quoted string (`"a-b"`).  For most of these the parser's error
  says so and suggests the quoted form.
- **The bareword charset is kept by hand in four places**, which must agree:
  `BAREWORD_FIRST`/`BAREWORD_REST` in `src/ts/fsl_parser.peg`,
  `BAREWORD_FIRST_RE`/`BAREWORD_REST_RE` in `src/ts/jssm_constants.ts`,
  `FAST_ATOM_RE` in `src/buildjs/fixparser.cjs`, and `FIRST`/`REST` in
  `src/ts/tests/bareword_charset.stoch.ts` (the drift guard).
- **`fixparser.cjs` patches the generated parser** (fast whitespace, atom and
  time-unit scanners).  It throws on pegjs-output drift — e.g. the time-unit
  scanner hard-codes the grammar's count of unit alternatives.  Update its
  patterns when you change those rules; don't delete the patch.
- **Enum val members** (`val x : enum(a, b);`) follow the bareword rules, but
  a comma ends the member, a quoted member is allowed, and a leading digit
  is an error (the grammar reports it, suggesting a quoted member).
- **Other hand-kept grammar mirrors:** the CM6 highlighter
  (`src/ts/cm6/fsl_language.ts`, guarded by
  `src/ts/cm6/tests/fsl_language.spec.ts`), the TextMate token tables
  (`build_fsl_tmlanguage.cjs`, guarded by
  `src/buildjs/tests/fsl_tmlanguage.spec.ts`, which also fails if the committed
  `dist/grammars/fsl.tmLanguage.json` drifts), and the value enums in
  `src/ts/language_service/completions.ts`.  Grammar changes touch these too.
- **New grammar rules, API exports, CLI flags and custom elements** belong in
  `src/data/teaching-surface.json` (teach or exclude).
  `node src/scripts/teaching_surface/check_partition.cjs` exits 1 on any
  unclaimed, double-claimed or unknown unit, but the build only reports it
  (`npm run check_teaching_surface`), so nothing else stops drift: compare
  its output before and after your change and add no new entries.
- **5 → 6 breaks are a manifest.**  A change that breaks a 5.x document or
  caller needs an entry in `v6_breaking_changes.json` and a section in
  `MIGRATING-5-to-6.md`.  Changes to v6-only behavior don't.
- **The default `jssm` import is bare functions in v6;** the `Machine` class
  lives at `jssm/compat`.  The main package is ESM-only; CJS and IIFE builds
  ship as `jssm-commonjs` and `jssm-iife`.  Web components have no `jssm-`
  prefix.
- Node ≥ 20 (`engines`); CI uses Node 24.
