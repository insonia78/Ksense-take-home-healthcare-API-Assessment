# Patient risk assessment

An Express service that fetches every patient page, computes risk alerts, and submits the alert lists to the assessment API.

Application and test sources are TypeScript. `npm run build` compiles the service to `dist/`; `npm start` builds and starts it.

## Run it

Requires Node.js 22.12 or newer. Copy `.env.example` to `.env` and set `API_KEY` to your assessment key. The `.env` file is git-ignored. Then run:

```powershell
npm install
npm start
```

The service listens on `http://127.0.0.1:3000` by default. Check `GET /health`; run the assessment and submit it with `POST /assessment/run`. The assessment route makes one submission per request, so use it deliberately; the assessment API limits submissions to three attempts. Set `ASSESSMENT_API_BASE_URL` or `PORT` to override the defaults.

Use [requests.http](./requests.http) with the VS Code REST Client extension to send these requests. Update `baseUrl` if you change the port; the assessment request consumes a submission attempt.

## Risk and data handling

Each category follows the specified thresholds; malformed or missing blood pressure, temperature, or age contributes zero points and flags that patient's ID in `data_quality_issues`. A fever alert requires a valid temperature of at least 99.6°F. The service accepts the documented `{ data: [...] }` response and direct patient arrays, follows pagination metadata when present, and falls back to a short final page when metadata is absent. It retries network failures, HTTP 429, and server errors up to four total attempts, honoring `Retry-After` when supplied.

## How I verified this

Run `npm run typecheck` to type-check the service and tests, and `npm test` for the Vitest suite. Tests cover every scoring boundary, mixed blood-pressure stages, malformed and absent measurements, exact alert lists, page traversal, transient retry behavior, authentication headers, submission payloads, and the Express route using mocked API responses.

By hand, I checked the thresholds against the supplied examples, including 120/79 (elevated), 119/80 (stage 1), 99.6°F (fever), and age 65 versus 66. I did not submit to the live assessment API because no API key was provided; with more time I would run a controlled end-to-end request against the live service and verify behavior against any additional response formats it returns.

## AI usage

I used the Copilot AI assistant in VS Code to implement the Express service, scoring rules, API client, tests, and this documentation. During the switch to Vitest, the first test run caught a Node test-runner-specific `t.after` cleanup hook that Vitest did not provide; I replaced it with `try/finally` server cleanup, and the full suite then passed. I also added a mixed-stage blood-pressure test after checking that systolic and diastolic readings must resolve to the higher stage. No live submission was used to claim verification.
