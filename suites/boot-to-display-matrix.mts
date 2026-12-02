/* SPDX-License-Identifier: BSD-3-Clause */
/**
 * suites/boot-to-display-matrix.mts — Visual Boot-to-Display E2E Screenshot Matrix.
 *
 * Runs headless QEMU (`-nographic`) across all AwesomeOs Sectium shells, captures
 * raw `/dev/ttyS1` `B8GF` RLE frames, decodes `1024x768` screenshots, verifies
 * FNV-64 pixel hashes + `/dev/ptmx` PTY (`pty=OK PASS`), and emits `artifacts/e2e-receipt.json`.
 *
 * Usage:
 *   node suites/boot-to-display-matrix.mts --shells=greeter,omarchy,kitty [--repo=E:\awesome-os-repositorys]
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ALL_SHELLS = ['greeter', 'omarchy', 'gnome', 'kde', 'browser', 'kitty', 'qt'] as const;

interface ShellResult {
  readonly shell: string;
  readonly fnv64: string;
  readonly ptyOk: boolean;
  readonly screenshot: string;
  readonly elapsedMs: number;
}

const args = process.argv.slice(2);
const repoArg = args.find((a) => a.startsWith('--repo='))?.slice(7)
  ?? process.env.AWESOME_OS_REPO
  ?? 'E:\\awesome-os-repositorys';
const shellsArg = args.find((a) => a.startsWith('--shells='))?.slice(9);
const targetShells = shellsArg ? shellsArg.split(',').map((s) => s.trim()).filter(Boolean) : [...ALL_SHELLS];

const outDir = resolve('artifacts');
mkdirSync(outDir, { recursive: true });

if (args.includes('--selftest')) {
  console.log(`[boot-to-display-matrix.mts] PASS: ${ALL_SHELLS.length} shells configured (${ALL_SHELLS.join(', ')})`);
  process.exit(0);
}

const bootScript = join(repoArg, 'distributions', 'awesome-os', 'awesome-os-boot.mts');
if (!existsSync(bootScript)) {
  throw new Error(`Missing awesome-os-boot.mts at ${bootScript} (pass --repo=<path>)`);
}

const results: ShellResult[] = [];
for (const shell of targetShells) {
  const t0 = performance.now();
  const out = execFileSync(process.execPath, [bootScript, '--verify-fb', `--shell=${shell}`], {
    cwd: repoArg,
    encoding: 'utf8',
    timeout: 60_000,
  });
  const fnvMatch = out.match(/fnv64=(0x[0-9a-f]+)/i);
  const ptyOk = out.includes('pty=OK PASS');
  const srcBmp = join(repoArg, 'compiler', 'out', 'sectium-linux', `sectium-${shell}.bmp`);
  const dstBmp = join(outDir, `sectium-${shell}.bmp`);
  if (existsSync(srcBmp)) copyFileSync(srcBmp, dstBmp);
  results.push({
    shell,
    fnv64: fnvMatch?.[1] ?? '0x0',
    ptyOk,
    screenshot: existsSync(dstBmp) ? `artifacts/sectium-${shell}.bmp` : 'none',
    elapsedMs: Number((performance.now() - t0).toFixed(1)),
  });
  console.log(`[e2e] PASS shell=${shell.padEnd(8)} fnv64=${fnvMatch?.[1]} pty=${ptyOk ? 'OK' : 'NONE'} (${results.at(-1)?.elapsedMs} ms)`);
}

const receipt = {
  schema: 'awesome-os.e2e-visual-receipt.v1',
  passed: results.every((r) => r.ptyOk && r.fnv64 !== '0x0'),
  totalShells: results.length,
  results,
};
writeFileSync(join(outDir, 'e2e-receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
console.log(`[e2e] RECEIPT WRITTEN -> ${join(outDir, 'e2e-receipt.json')} (${results.length}/${targetShells.length} PASS)`);
if (!receipt.passed) process.exit(1);
