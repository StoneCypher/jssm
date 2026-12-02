import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { invokeBySpawn } from '../../cli/dispatcher';
import { cli as renderCli } from '../../cli/subcommands/render/plugin';
import { cli as codegenCli } from '../../cli/subcommands/codegen/plugin';
import { codegen } from '../../cli/subcommands/codegen/codegen';
import { exportMachine } from '../../cli/subcommands/export/export';
import { importMachine } from '../../cli/subcommands/import/import';
import { from } from '../../jssm';

const quiet = async <T>(fn: () => Promise<T>): Promise<{ r: T; err: string; out: string }> => {
  const e: string[] = [], o: string[] = [];
  const we = process.stderr.write, wo = process.stdout.write;
  (process.stderr as any).write = (s: unknown) => { e.push(String(s)); return true; };
  (process.stdout as any).write = (s: unknown) => { o.push(String(s)); return true; };
  try { return { r: await fn(), err: e.join(''), out: o.join('') }; }
  finally { process.stderr.write = we; process.stdout.write = wo; }
};

describe('B-C1 dispatcher: a signal-killed plugin is a failure', () => {
  it.skipIf(process.platform === 'win32')('returns a non-zero code (128+signal) instead of null', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'bw-disp-'));
    const plugin = join(dir, 'fsl-crash');
    await fs.writeFile(plugin, '#!/bin/sh\nkill -9 $$\n', { mode: 0o755 });
    const code = await invokeBySpawn(plugin, []);
    expect(code).toBe(137);
  });
});

describe('B-C2 config outDir does not veto an explicit --stdout / --output', () => {
  it('render --stdout works under a project config that sets render.outDir', async () => {
    const work = await fs.mkdtemp(join(tmpdir(), 'bw-rc-'));
    await fs.mkdir(join(work, '.fsl'));
    await fs.writeFile(join(work, '.fsl', 'config.json'), JSON.stringify({ render: { outDir: 'renders' } }));
    await fs.writeFile(join(work, 'm.fsl'), "a 'go' -> b;");
    const prev = process.cwd(); process.chdir(work);
    try {
      const { r, err, out } = await quiet(() => renderCli(['m.fsl', '--target', 'dot', '--stdout']));
      expect(err).toBe('');
      expect(r).toBe(0);
      expect(out).toContain('digraph');
    } finally { process.chdir(prev); }
  });
  it('an explicit --out-dir together with --stdout is still rejected', async () => {
    const { r, err } = await quiet(() => renderCli(['m.fsl', '--out-dir', 'x', '--stdout', '--no-config']));
    expect(r).toBe(1);
    expect(err).toContain('mutually exclusive');
  });
});

describe('B-C3 codegen multi-input refuses basename collisions', () => {
  it('does not silently overwrite the first output', async () => {
    const work = await fs.mkdtemp(join(tmpdir(), 'bw-cg-'));
    for (const d of ['a', 'b', 'out']) { await fs.mkdir(join(work, d)); }
    await fs.writeFile(join(work, 'a', 'm.fsl'), "AlphaOne 'go' -> AlphaTwo;");
    await fs.writeFile(join(work, 'b', 'm.fsl'), "BetaOne 'go' -> BetaTwo;");
    const { r, err } = await quiet(() => codegenCli([join(work, 'a', 'm.fsl'), join(work, 'b', 'm.fsl'), '--out-dir', join(work, 'out'), '--no-config']));
    expect(r).toBe(1);
    expect(err).toContain('refusing to overwrite');
    expect(await fs.readFile(join(work, 'out', 'm.ts'), 'utf8')).toContain('AlphaOne');
  });
});

describe('B-C4 generated code ignores Object.prototype keys', () => {
  it('action("toString") is rejected and step() from a state named constructor is a no-op', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'bw-gen-'));
    const write = async (fsl: string, name: string): Promise<any> => {
      const p = join(dir, `${name}.mjs`);
      await fs.writeFile(p, codegen(fsl, { target: 'native:javascript', name }).content);
      const mod = await import(pathToFileURL(p).href);
      return mod[name];
    };
    const Light = await write("Off 'flip' -> On 'flip' -> Off;", 'Light');
    const l = new Light();
    expect(l.action('toString')).toBe(false);
    expect(l.action('__proto__')).toBe(false);
    expect(l.state).toBe('Off');
    const Ctor = await write("constructor 'go' -> done;", 'Ctor');
    const c = new Ctor();
    expect(c.step()).toBe(false);
    expect(c.state).toBe('constructor');
    expect(c.action('go')).toBe(true);
    const Proto = await write("__proto__ 'go' -> done;", 'Proto');
    const p = new Proto();
    expect(p.actions()).toEqual(['go']);
    expect(p.action('go')).toBe(true);
    expect(p.state).toBe('done');
  });
});

describe('B-C5 FSL -> JSON -> FSL keeps the start state', () => {
  it('re-imported FSL starts where the original did', () => {
    const src = "start_states: [Idle];\nRunning 'stop' -> Idle 'start' -> Running;\n";
    const json = exportMachine(src, { format: 'json' }).output;
    const back = importMachine(json, { format: 'json' }).output;
    expect(from(back).state()).toBe('Idle');
  });
});
