# Contributing

## Checks on each pull request

Each pull request to `master` runs the workflow "CI checks" (`.github/workflows/pull-request-ci.yml`). The same checks run after each merge to `master`.

- **Lint and unit tests in the image:** the job builds the image from the `Dockerfile`, the same image that ships. In that image it runs ESLint (`npm run lint`) and the Jest tests one time (`npm run test:ci`). The image uses Node.js 12.19.0. The containers have no network: a unit test may not read a database or an outside service. Use a mock of `pg`, as the tests in `src/` do.
- **CI passed:** this job passes only when each job above passes. A branch rule can require this one check.

### Run the checks locally

With Docker, the same as CI:

```
docker build --tag web-map-api:ci .
docker run --rm --network none web-map-api:ci npm run lint
docker run --rm --network none web-map-api:ci npm run test:ci
```

Without Docker, use Node.js 12, then:

```
npm ci
npm run lint
npm run test:ci
```

`npm test` runs Jest in watch mode: it does not end, so CI uses `npm run test:ci`.

### When a check fails

Open the run from the checks list of the pull request, and read the log of the failed step. Run the same commands locally, fix the cause, and push again. The new push starts a new run and stops the older run.

## Changing a workflow

A PR that changes a file in `.github/workflows` has two rules:

- **Pinned actions:** each new `uses:` line needs the full commit SHA of the action, with the version in a comment, for example `uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`. To find the SHA of a version: `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`, for example `gh api repos/actions/checkout/commits/v7.0.1 --jq .sha`.
- **Token permissions:** each new workflow has a top-level `permissions` block with `contents: read`. A job that must write (for example, a comment on a PR) gets only the access that it needs, in its own `permissions` block.
