# 2026 Builder Archive — Gemini + Solana Time Capsule

An interactive, zero-build, `$0/mo` **2026 Builder Time Capsule** created for the **[DEV New Year Challenge](https://dev.to/challenges/new-year-2026-12-30)** (*Build Your 2026 Archive*).

- **Live Demo:** https://pabloamazonantigravity.github.io/2026-builder-archive/
- **Prize Categories:** Best Use of **Solana** & Best Use of **Google AI (Gemini)**

![2026 Builder Archive Preview](./docs/preview.png)

## Features

1. **Interactive 2026 Shipped Timeline & Category Telemetry**
   - Filter milestones across `AI & MCP`, `Security`, `Solana & x402`, `Automation`, and `Infrastructure`.
   - Load **any GitHub username** live in the browser (`api.github.com/users/{user}/repos` + `dev.to/api/articles`).
2. **Google AI (Gemini 2.5 Flash) — "Ask My 2026 Archive"**
   - 4 instant pre-computed reflections so reviewers can explore immediately without a key.
   - Live BYOK Q&A calling Gemini 2.5 Flash grounded directly in the loaded archive JSON (API key stays strictly in RAM — never stored in `localStorage`).
3. **Solana On-Chain Time Capsule Seal**
   - Deterministic Web Crypto **SHA-256** digest over canonical sorted JSON (recomputes dynamically when switching GitHub users).
   - Live **Solana Mainnet RPC** verification (`getSlot`, `getBalance`, `getSignaturesForAddress`) with fallback endpoints.
   - One-click **Phantom wallet signature** (`window.solana.signMessage`) and copyable **Solana Memo Program** CLI command.

## Run Locally

```bash
python -m http.server 8000
# Open http://localhost:8000
```

## License

MIT — see [LICENSE](./LICENSE).
