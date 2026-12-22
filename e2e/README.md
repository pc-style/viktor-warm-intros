# End-to-end tests

`npm run test:e2e` builds the app and drives it in Chromium the way a reviewer would, against a real Convex backend on your machine. It needs no account, key or running server. The first run downloads Chromium and the Convex backend.

A mock server answers for the model, so runs are free and repeatable. The backend lives in `.convex/e2e`, which every run deletes. Your own `npm run backend` data and `.env.local` stay as they are.

[`viktor.ts`](viktor.ts) holds every label and step the tests use. If you rename a control or add a step, such as another screen after Connect, change it there. [`journey.e2e.ts`](journey.e2e.ts) only says what should happen. If you change what the app asks the model for, update the canned answers in [`model.mjs`](model.mjs). A request the mock doesn’t understand prints `Mock model rejected` in the test output.

When a test fails, run `npx playwright show-trace` on the `trace.zip` it names. Backend logs are in `.convex/e2e/stack.log`. In GitHub Actions, both are in the `e2e-failure` artifact.
