/* SPDX-License-Identifier: BSD-3-Clause */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { B8gfHeadlessDesktopDriver, desktopTest } from './desktop-e2e-dsl.mts';

describe('awesome-os/e2e-tests — OS Desktop E2E Sugar DSL (Placement, Minimize/Restore, Input, Pixels)', () => {
  it('verifies screen placement, minimize/restore lifecycle, click/key injection, and non-blank pixels', async () => {
    const driver = new B8gfHeadlessDesktopDriver(1920, 1080);

    const receipt = await desktopTest('03-tiling-wm-shell', driver)
      .launch({ x: 80, y: 60, width: 1024, height: 768 })
      .assertVisible(true)
      .assertRect({ x: 80, y: 60, width: 1024, height: 768 })
      .minimize()
      .assertMinimized(true)
      .assertVisible(false)
      .restore()
      .assertMinimized(false)
      .assertVisible(true)
      .assertRect({ x: 80, y: 60, width: 1024, height: 768 })
      .moveTo(200, 120, 1280, 720)
      .assertRect({ x: 200, y: 120, width: 1280, height: 720 })
      .clickAt(512, 384)
      .typeKeys('n')
      .assertRegionNonBlank({ x: 0, y: 0, width: 1280, height: 720 })
      .maximize()
      .assertRect({ x: 0, y: 0, width: 1920, height: 1080 })
      .run();

    assert.equal(receipt.status, 'PROVED_DONE');
    assert.equal(receipt.stepsPassed, 17);
    assert.deepEqual(driver.inputLog, ['C:03-tiling-wm-shell:512,384', 'K:03-tiling-wm-shell:n']);
  });

  it('fails honestly when asserting non-blank pixels or clicking a minimized window', async () => {
    const receipt = await desktopTest('minimized-app-check')
      .launch({ x: 0, y: 0, width: 800, height: 600 })
      .minimize()
      .assertRegionNonBlank({ x: 0, y: 0, width: 800, height: 600 })
      .run();

    assert.equal(receipt.status, 'FAILED');
    assert.ok(receipt.error?.includes('Expected non-blank pixels'));
  });
});
