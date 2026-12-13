# Security as built

Status: current. Part of [what is built](README.md).

## Browser sessions

[Decision 015](../decisions/015-browser-sessions.md). Every browser route needs a session;
health needs neither. Upload and review.json routes take the push token or a session
([decision 017](../decisions/017-browser-zip-upload.md)): a request with `Authorization` is
checked as a token only; one with a cookie and no `Authorization` as a session.

- **Upload a bundle.** The page unpacks the .zip itself; the server never parses an
  archive. The reader refuses links, odd paths, duplicates, overlaps, encryption, ZIP64
  and bomb-like sizes before sending, and every file then meets the push checks.
- **Batches.** `POST /api/v1/uploads/{id}/batch` is an upload route with the same
  credentials. Its body is split with exact bounds before anything is written, and each
  file is hashed and stored as a chunk is ([decision 018](../decisions/018-upload-batches.md)).

- **Exchange.** `POST /api/v1/session` with `X-Beetle-Design: session`, the exact origin as
  `Origin` and `Sec-Fetch-Site: same-origin`. Each exchange mints a new 256-bit token in
  the `bd_session` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/api/`, `Secure` on HTTPS,
  8 hours). Only its SHA-256 is stored. The CSRF token is derived from the session token.
- **Writes** from a browser also need `X-CSRF-Token` and the exact `Origin`; any request
  with `Sec-Fetch-Site` other than `same-origin` is refused. A cookie sent twice is ignored.
- **Access.** `BEETLE_DESIGN_ACCESS=local` (default) needs a loopback origin and bind, and
  the exchange needs nothing more. `network` needs an `https://` origin, and the exchange
  needs a pairing code from `docker compose run --rm setup pair`: one code at a time, used
  once, valid 10 minutes. Setup and the backend refuse a non-loopback origin or bind
  without `network`.
- **Limits.** 10 exchanges a minute per client address (nginx sets `X-Real-IP`). Codes:
  `session_required` or `pairing_required` (401), `exchange_refused`, `pairing_invalid`,
  `csrf_invalid`, `cross_site` (403), `too_many_attempts` (429).

## Supply chain

- `.github/workflows/ci.yml` pins every action by commit SHA; checkouts keep no credentials
  and the workflow token is read-only. `npm ci --ignore-scripts` everywhere: `sharp` and
  `esbuild` ship prebuilt platform packages, so no install script runs.
- The `Dockerfile` pins base images by multi-arch digest (amd64 and arm64). Runtime images
  apply Alpine's published fixes at build time; the backend image has no npm, npx,
  corepack or yarn. The web image uses nginx mainline (1.31).
- `ci/supply-chain` (not a required check yet) runs `npm audit --omit=dev
  --audit-level=high`, writes a CycloneDX SBOM per image with a digest-pinned Trivy and
  uploads them as the `sbom` artifact, then fails on fixable HIGH or CRITICAL findings.
- `.github/dependabot.yml` proposes weekly updates for actions, npm packages and images.
