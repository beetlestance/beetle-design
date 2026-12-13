# Screenshot cases

Viewports: `D` desktop 1440, `P` phone 390, `T` tablet 834, `U` ultrawide 2560.

## 1. Session and connection — `specs/session.visual.ts`

- [x] session-signed-out — Session / Signed out — session 401 unpaired, loopback — D P
- [x] connection-lost — — Organization from cache when the API stops answering — D
- [x] connection-lost-never-loaded — — — nothing loaded yet variant — D
- [!] upgrade-settings-draining — Upgrade / States — contract has no draining phase — D

## 2. Shell, overview and navigation — `specs/overview/`

- [x] overview — Overview — workspace dashboard, populated — D P
- [ ] overview-search — Overview / Search — search typed in overview — D
