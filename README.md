# `awesome-os/e2e-tests`

> **Dedicated Visual Boot-to-Display E2E Suite for AwesomeOs** — boots headless Linux (`-nographic`), captures `1024×768` `B8GF` screenshots across all 6 Sectium shells + Greeter, verifies FNV-64 framebuffer hashes + `/dev/ptmx` PTY (`pty=OK PASS`), and publishes screenshots as GitHub Actions Artifacts.

## Run Locally (Full 7-Shell Visual Matrix)

```powershell
# Run all 7 shells (greeter, omarchy, gnome, kde, browser, kitty, qt)
node suites/boot-to-display-matrix.mts --repo=E:\awesome-os-repositorys

# Run a fast subset
node suites/boot-to-display-matrix.mts --shells=greeter,omarchy,kitty --repo=E:\awesome-os-repositorys

# Run unit policy tests
node --test suites/boot-display-policy.test.mts
```

## Outputs (`artifacts/`)
- `artifacts/sectium-<shell>.bmp` — exact `1024×768` framebuffer rendered by zero-libc Linux `sectium-fb` over raw `/dev/ttyS1`
- `artifacts/e2e-receipt.json` — deterministic FNV-64 pixel hashes, PTY status, and per-shell timings
