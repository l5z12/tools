# L5Z12 Tools

A local-first toolbox organized by searchable hashtags, built with Astro, TypeScript, Bun, and WebAssembly.

Live site: https://tools.l5z12.dev

## Development

Requires Bun, Rust (`wasm32-unknown-unknown` target and `wasm-pack`), Go, and Node.js. Run `bun run doctor` to check prerequisites.

```sh
bun install --frozen-lockfile
bun run prepare:assets
bun run dev
```

The dev server runs at http://127.0.0.1:4173.

## Verification & Deployment

```sh
bun run verify              # format, SPDX, typecheck, build, and all tests
bun run test -- sql workers # run specific test suites
bun run build               # build static site to dist/
bun run dev:worker          # preview dist/ via Wrangler at http://127.0.0.1:8787
bun run deploy              # build and deploy to Cloudflare Workers
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for architecture and contribution guidelines.

## License

Licensed under [AGPL-3.0-only](LICENSE). See [runtime notices](public/licenses/NOTICE.txt), [vendored source provenance](vendor/README.md), and [reference data attribution](public/data/references/NOTICE.txt).
