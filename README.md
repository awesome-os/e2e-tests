# `awesome-os/e2e-tests`

> **Dedicated Visual Boot-to-Display E2E Suite for AwesomeOs** — powered by [`stealify/stealify`](https://github.com/stealify/stealify) and [`ghcr.io/dockerimages/stealify:latest`](https://github.com/dockerimages/stealify). Boots headless Linux (`-nographic`), captures `1024×768` `B8GF` screenshots across all 6 Sectium shells + Greeter, verifies FNV-64 framebuffer hashes + `/dev/ptmx` PTY (`pty=OK PASS`), and publishes screenshots as GitHub Actions Artifacts.

## Run via `stealify` or `ghcr.io/dockerimages/stealify`

```sh
# 1. Zero-install via our Stealify OCI container (Linux / macOS / CI)
docker run --rm -v "$PWD:/workspace" ghcr.io/dockerimages/stealify:latest suites/boot-to-display-matrix.mts --selftest

# 2. Local Stealify runtime (Full 7-shell visual matrix: greeter, omarchy, gnome, kde, browser, kitty, qt)
stealify suites/boot-to-display-matrix.mts --repo=E:\awesome-os-repositorys

# 3. Fast 3-shell subset (Greeter + Omarchy + Kitty)
stealify suites/boot-to-display-matrix.mts --shells=greeter,omarchy,kitty --repo=E:\awesome-os-repositorys

# 4. Boot-to-Display 3-line policy unit tests
stealify --test suites/boot-display-policy.test.mts
```

## Outputs (`artifacts/`)
- `artifacts/sectium-<shell>.bmp` — exact `1024×768` framebuffer rendered by zero-libc Linux `sectium-fb` over raw `/dev/ttyS1`
- `artifacts/e2e-receipt.json` — deterministic FNV-64 pixel hashes, PTY status (`pty=OK PASS`), and per-shell timings
