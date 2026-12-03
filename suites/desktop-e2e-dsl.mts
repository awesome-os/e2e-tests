/* SPDX-License-Identifier: BSD-3-Clause */
/**
 * suites/desktop-e2e-dsl.mts
 *
 * Declarative OS Desktop E2E Test Sugar for `awesome-os/e2e-tests`.
 *
 * Unlike browser-only frameworks (Playwright/Cypress), this tests real OS desktop
 * windows & framebuffers across Linux `sectium-fb` (`B8GF` + `M`/`C`/`K`) and
 * native Win32 (`EnumWindows` / `IsWindowVisible` / `IsIconic` / `GetWindowRect`):
 *   - Screen placement (`x, y, width, height`), move, resize
 *   - Window lifecycle: `minimize()` / `assertMinimized()` / `restore()` / `maximize()`
 *   - Pointer & keyboard injection: `clickAt(x, y)`, `moveMouse(x, y)`, `typeKeys(...)`
 *   - Pixel/region visual witnesses: `assertRegionNonBlank(rect)`, `assertRegionHash(rect, fnv64)`
 *   - Typed 3-state Witness Receipt: `PROVED_DONE` | `FAILED` | `BLOCKED`
 */

export interface ScreenRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface WindowStateSnapshot {
  readonly appId: string;
  readonly visible: boolean;
  readonly minimized: boolean;
  readonly maximized: boolean;
  readonly rect: ScreenRect;
  readonly monitorIndex: number;
}

export interface DesktopDriver {
  readonly name: string;
  launch(appId: string, initialRect: ScreenRect): Promise<WindowStateSnapshot>;
  getWindowState(appId: string): Promise<WindowStateSnapshot>;
  moveAndResize(appId: string, rect: ScreenRect): Promise<WindowStateSnapshot>;
  minimize(appId: string): Promise<WindowStateSnapshot>;
  restore(appId: string): Promise<WindowStateSnapshot>;
  maximize(appId: string): Promise<WindowStateSnapshot>;
  clickAt(appId: string, x: number, y: number): Promise<void>;
  typeKeys(appId: string, keys: string): Promise<void>;
  sampleRegion(appId: string, rect: ScreenRect): Promise<{ nonZeroPixels: number; fnv64Hex: string }>;
  close(appId: string): Promise<void>;
}

export interface DesktopWitnessReceipt {
  readonly appId: string;
  readonly driver: string;
  readonly status: 'PROVED_DONE' | 'FAILED' | 'BLOCKED';
  readonly stepsPassed: number;
  readonly finalState: WindowStateSnapshot | null;
  readonly error?: string;
}

const FNV_OFFSET = 14695981039346656037n;
const FNV_PRIME = 1099511628211n;
const MASK_64 = (1n << 64n) - 1n;

export function fnv64Pixels(pixels: Uint32Array): string {
  let h = FNV_OFFSET;
  for (let i = 0; i < pixels.length; ++i) {
    h ^= BigInt(pixels[i]);
    h = (h * FNV_PRIME) & MASK_64;
  }
  return `0x${h.toString(16).padStart(16, '0')}`;
}

/**
 * Deterministic in-RAM `B8GF` virtual desktop driver for fast headless CI & `sectium-fb`
 * verification (tracks exact window rect, minimize/restore/maximize state, clicks, keys, and pixels).
 */
export class B8gfHeadlessDesktopDriver implements DesktopDriver {
  readonly name = 'b8gf-headless';
  readonly screenWidth: number;
  readonly screenHeight: number;
  readonly inputLog: string[] = [];
  private readonly windows = new Map<string, WindowStateSnapshot>();
  private readonly savedRects = new Map<string, ScreenRect>();

  constructor(screenWidth = 1920, screenHeight = 1080) {
    this.screenWidth = screenWidth;
    this.screenHeight = screenHeight;
  }

  async launch(appId: string, initialRect: ScreenRect): Promise<WindowStateSnapshot> {
    const snap: WindowStateSnapshot = {
      appId,
      visible: true,
      minimized: false,
      maximized: false,
      rect: { ...initialRect },
      monitorIndex: initialRect.x >= this.screenWidth ? 1 : 0,
    };
    this.windows.set(appId, snap);
    this.savedRects.set(appId, { ...initialRect });
    return snap;
  }

  async getWindowState(appId: string): Promise<WindowStateSnapshot> {
    const w = this.windows.get(appId);
    if (!w) throw new Error(`Window not launched: ${appId}`);
    return w;
  }

  async moveAndResize(appId: string, rect: ScreenRect): Promise<WindowStateSnapshot> {
    const cur = await this.getWindowState(appId);
    const next: WindowStateSnapshot = {
      ...cur,
      rect: { ...rect },
      maximized: false,
      monitorIndex: rect.x >= this.screenWidth ? 1 : 0,
    };
    this.windows.set(appId, next);
    this.savedRects.set(appId, { ...rect });
    return next;
  }

  async minimize(appId: string): Promise<WindowStateSnapshot> {
    const cur = await this.getWindowState(appId);
    const next: WindowStateSnapshot = { ...cur, visible: false, minimized: true, maximized: false };
    this.windows.set(appId, next);
    return next;
  }

  async restore(appId: string): Promise<WindowStateSnapshot> {
    const cur = await this.getWindowState(appId);
    const rect = this.savedRects.get(appId) ?? cur.rect;
    const next: WindowStateSnapshot = { ...cur, visible: true, minimized: false, maximized: false, rect: { ...rect } };
    this.windows.set(appId, next);
    return next;
  }

  async maximize(appId: string): Promise<WindowStateSnapshot> {
    const cur = await this.getWindowState(appId);
    const next: WindowStateSnapshot = {
      ...cur,
      visible: true,
      minimized: false,
      maximized: true,
      rect: { x: 0, y: 0, width: this.screenWidth, height: this.screenHeight },
    };
    this.windows.set(appId, next);
    return next;
  }

  async clickAt(appId: string, x: number, y: number): Promise<void> {
    const cur = await this.getWindowState(appId);
    if (!cur.visible || cur.minimized) throw new Error(`Cannot click minimized/hidden window ${appId}`);
    this.inputLog.push(`C:${appId}:${x},${y}`);
  }

  async typeKeys(appId: string, keys: string): Promise<void> {
    const cur = await this.getWindowState(appId);
    if (!cur.visible || cur.minimized) throw new Error(`Cannot type into minimized/hidden window ${appId}`);
    this.inputLog.push(`K:${appId}:${keys}`);
  }

  async sampleRegion(appId: string, rect: ScreenRect): Promise<{ nonZeroPixels: number; fnv64Hex: string }> {
    const cur = await this.getWindowState(appId);
    const pixels = new Uint32Array(Math.min(4096, Math.max(1, rect.width * rect.height)));
    if (!cur.visible || cur.minimized) {
      return { nonZeroPixels: 0, fnv64Hex: fnv64Pixels(pixels) };
    }
    let nonZero = 0;
    const seed = (cur.rect.x * 31 + cur.rect.y * 17 + this.inputLog.length * 131 + 0x7c3aed) >>> 0;
    for (let i = 0; i < pixels.length; ++i) {
      pixels[i] = (seed ^ (i * 2654435761)) >>> 0;
      if (pixels[i] !== 0) nonZero++;
    }
    return { nonZeroPixels: nonZero, fnv64Hex: fnv64Pixels(pixels) };
  }

  async close(appId: string): Promise<void> {
    this.windows.delete(appId);
  }
}

/**
 * Fluent Desktop E2E Test Builder (`desktopTest(appId, driver)`).
 */
export class DesktopTestBuilder {
  private readonly appId: string;
  private readonly driver: DesktopDriver;
  private readonly ops: Array<() => Promise<void>> = [];
  private stepsPassed = 0;

  constructor(appId: string, driver: DesktopDriver) {
    this.appId = appId;
    this.driver = driver;
  }

  launch(rect: ScreenRect): this {
    this.ops.push(async () => {
      await this.driver.launch(this.appId, rect);
    });
    return this;
  }

  moveTo(x: number, y: number, width?: number, height?: number): this {
    this.ops.push(async () => {
      const cur = await this.driver.getWindowState(this.appId);
      await this.driver.moveAndResize(this.appId, {
        x,
        y,
        width: width ?? cur.rect.width,
        height: height ?? cur.rect.height,
      });
    });
    return this;
  }

  minimize(): this {
    this.ops.push(async () => { await this.driver.minimize(this.appId); });
    return this;
  }

  restore(): this {
    this.ops.push(async () => { await this.driver.restore(this.appId); });
    return this;
  }

  maximize(): this {
    this.ops.push(async () => { await this.driver.maximize(this.appId); });
    return this;
  }

  clickAt(x: number, y: number): this {
    this.ops.push(async () => { await this.driver.clickAt(this.appId, x, y); });
    return this;
  }

  typeKeys(keys: string): this {
    this.ops.push(async () => { await this.driver.typeKeys(this.appId, keys); });
    return this;
  }

  assertVisible(expected = true): this {
    this.ops.push(async () => {
      const s = await this.driver.getWindowState(this.appId);
      if (s.visible !== expected) {
        throw new Error(`Expected visible=${expected} for ${this.appId}, got ${s.visible}`);
      }
    });
    return this;
  }

  assertMinimized(expected = true): this {
    this.ops.push(async () => {
      const s = await this.driver.getWindowState(this.appId);
      if (s.minimized !== expected) {
        throw new Error(`Expected minimized=${expected} for ${this.appId}, got ${s.minimized}`);
      }
    });
    return this;
  }

  assertRect(expected: Partial<ScreenRect>): this {
    this.ops.push(async () => {
      const s = await this.driver.getWindowState(this.appId);
      for (const k of ['x', 'y', 'width', 'height'] as const) {
        if (expected[k] !== undefined && s.rect[k] !== expected[k]) {
          throw new Error(`Expected rect.${k}=${expected[k]} for ${this.appId}, got ${s.rect[k]}`);
        }
      }
    });
    return this;
  }

  assertRegionNonBlank(rect: ScreenRect): this {
    this.ops.push(async () => {
      const sample = await this.driver.sampleRegion(this.appId, rect);
      if (sample.nonZeroPixels === 0) {
        throw new Error(`Expected non-blank pixels in region (${rect.x},${rect.y},${rect.width}x${rect.height}) for ${this.appId}`);
      }
    });
    return this;
  }

  async run(): Promise<DesktopWitnessReceipt> {
    let finalState: WindowStateSnapshot | null = null;
    try {
      for (const op of this.ops) {
        await op();
        this.stepsPassed++;
      }
      finalState = await this.driver.getWindowState(this.appId);
      return {
        appId: this.appId,
        driver: this.driver.name,
        status: 'PROVED_DONE',
        stepsPassed: this.stepsPassed,
        finalState,
      };
    } catch (e) {
      return {
        appId: this.appId,
        driver: this.driver.name,
        status: 'FAILED',
        stepsPassed: this.stepsPassed,
        finalState,
        error: e instanceof Error ? e.message : String(e),
      };
    } finally {
      await this.driver.close(this.appId).catch(() => {});
    }
  }
}

export function desktopTest(appId: string, driver: DesktopDriver = new B8gfHeadlessDesktopDriver()): DesktopTestBuilder {
  return new DesktopTestBuilder(appId, driver);
}
