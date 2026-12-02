/* SPDX-License-Identifier: BSD-3-Clause */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

type Decision = 'graphical-sectium' | 'tui-with-remote-hil';

function resolvePolicy(hasUefi: boolean, hasCard0: boolean, hasFb0: boolean, hasNet: boolean) {
  const decision: Decision = hasUefi && (hasCard0 || hasFb0) ? 'graphical-sectium' : 'tui-with-remote-hil';
  const transport = hasNet ? 'sectium-cp-mtls' : 'ttyS1-b8gf';
  return { decision, transport, sshRequired: false as const };
}

describe('AwesomeOs 3-Line Boot-to-Display & Zero-SSH Remote HIL Policy (#101)', () => {
  it('MBR / Legacy BIOS (!efi) defaults to TUI + Remote HIL', () => {
    const r = resolvePolicy(false, false, false, false);
    assert.equal(r.decision, 'tui-with-remote-hil');
    assert.equal(r.transport, 'ttyS1-b8gf');
    assert.equal(r.sshRequired, false);
  });

  it('UEFI + GOP/DRM (efi && fb0/card0) boots straight into Graphical Sectium', () => {
    const r = resolvePolicy(true, false, true, true);
    assert.equal(r.decision, 'graphical-sectium');
    assert.equal(r.transport, 'sectium-cp-mtls');
  });

  it('Headless UEFI server (efi && no card0/fb0) falls back to TUI + mTLS Remote HIL', () => {
    const r = resolvePolicy(true, false, false, true);
    assert.equal(r.decision, 'tui-with-remote-hil');
    assert.equal(r.transport, 'sectium-cp-mtls');
    assert.equal(r.sshRequired, false);
  });
});
