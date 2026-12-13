# Contributing

## Checks on each pull request

Each pull request to `master` runs the workflow "CI checks" (`.github/workflows/pull-request-ci.yml`). The same checks run after each merge to `master`.

- **Lint and tests in the image:** the job builds the image from the `Dockerfile`, the same image that ships. In that image it runs ESLint (`npm run lint`) and the Jest unit tests one time (`npm run test:ci`). The image uses Node.js 12.19.0. The containers of these 2 steps have no network: a unit test may not read a database or an outside service. Use a mock of `pg`, as the tests in `src/` do. Then the job runs the end-to-end tests (below) with the same image.
- **CI passed:** this job passes only when each job above passes. A branch rule can require this one check.

### The end-to-end tests

The unit tests use a mock of the database, so no unit test runs the SQL of a route. The end-to-end tests do:

- `e2e/run.sh <image>` starts PostgreSQL 17 with PostGIS 3.5 (the versions of production, pinned by digest) in Docker, loads the seed `e2e/seed.sql`, and runs `npm run test:e2e` in the image of the API against it. The containers are removed at the end.
- `e2e/seed.sql` has the tables and the columns that the statements of the API read, with the column types of production, and a few trees for each map mode. Its header lists the places and the trees.
- `e2e/routes.e2e.js` requests each route and map mode (with Jest and supertest) and checks the exact answer that the seed gives: the clusters and their counts, the tree ids, the zoom targets, and the public fields of a tree and of an organization.

Not tested: a certificate token map (`/trees?token=`) at zoom 16 and more. Its statement puts the join of the certificates after `WHERE`, and the database rejects it. This is a known defect.

In production, the API reads its database directly, so the tests have no other service between the API and the database.

To run them locally (Docker and Bash):

```
docker build --tag web-map-api:ci .
bash e2e/run.sh web-map-api:ci
```

When a test fails, its message has the warning and error lines that the API wrote for the request, for example the error of the database.

**A change of a statement, a table, a column or a map mode:** add the rows to `e2e/seed.sql` (with the column type of production) and a test to `e2e/routes.e2e.js` with the answer that you expect from the seed. Make the expected values by hand from the seed, not from a run of the code. Check that the new test fails when the statement is wrong.

### Run the checks locally

With Docker, the same as CI:

```
docker build --tag web-map-api:ci .
docker run --rm --network none web-map-api:ci npm run lint
docker run --rm --network none web-map-api:ci npm run test:ci
bash e2e/run.sh web-map-api:ci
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
