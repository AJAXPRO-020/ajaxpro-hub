# AjaxPro Hub development source

This checkout is the canonical local source for AjaxPro Hub development and deployments.

- Repository: `https://github.com/AJAXPRO-020/ajaxpro-hub.git`
- Branch: `main`
- Local path: `/Users/zag/Documents/ajaxpro-hub`
- Current release baseline: `459b7ea`
- Production alias: `https://ajaxpro.fans`
- Public build: `node scripts/build-public.mjs`
- Typecheck: `npm run typecheck`
- Full test command: `npm test`
- Reproducible test command in this environment: `node --import tsx --test tests/*.test.ts`
- Browser compatibility runner: Playwright Firefox/WebKit plus Chrome launched with `--remote-debugging-port` and tested through `connectOverCDP`.

The Shirt Battle production logic lives in `assets/shirt-battle/battle-logic.js` and its direct regression test is `tests/shirt-battle-logic.test.js`.

The full `tsx --test` runner currently requires an IPC pipe that is blocked by this managed execution environment. TypeScript checking, the public build, direct Shirt Battle regression tests, and dependency auditing remain runnable from this checkout.

For browser tests, install the existing Playwright browsers with `node node_modules/playwright/cli.js install firefox webkit`. Native file sharing and photo-roll behavior must still be checked on physical iOS and Android devices; desktop browser emulation is not evidence for those platform behaviors.
