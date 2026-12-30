# bng-metric-frontend

[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_bng-metric-frontend&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=DEFRA_bng-metric-frontend)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_bng-metric-frontend&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=DEFRA_bng-metric-frontend)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_bng-metric-frontend&metric=coverage)](https://sonarcloud.io/summary/new_code?id=DEFRA_bng-metric-frontend)

Core delivery platform Node.js Frontend Template.

- [Requirements](#requirements)
  - [Node.js](#nodejs)
- [Server-side Caching](#server-side-caching)
- [Redis](#redis)
- [Local Development](#local-development)
  - [Setup](#setup)
  - [Development](#development)
  - [Production](#production)
  - [Npm scripts](#npm-scripts)
  - [Update dependencies](#update-dependencies)
  - [Formatting](#formatting)
    - [Windows prettier issue](#windows-prettier-issue)
- [Docker](#docker)
  - [Development image](#development-image)
  - [Production image](#production-image)
  - [Docker Compose](#docker-compose)
  - [Dependabot](#dependabot)
  - [SonarCloud](#sonarcloud)
- [Security](#security)
- [Licence](#licence)
  - [About the licence](#about-the-licence)

## Requirements

### Node.js

Please install [Node.js](http://nodejs.org/) `>= v22` and [npm](https://nodejs.org/) `>= v9`. You will find it
easier to use the Node Version Manager [nvm](https://github.com/creationix/nvm)

To use the correct version of Node.js for this application, via nvm:

```bash
cd bng-metric-frontend
nvm use
```

## Server-side Caching

We use Catbox for server-side caching. By default the service will use CatboxRedis when deployed and CatboxMemory for
local development.
You can override the default behaviour by setting the `SESSION_CACHE_ENGINE` environment variable to either `redis` or
`memory`.

Please note: CatboxMemory (`memory`) is _not_ suitable for production use! The cache will not be shared between each
instance of the service and it will not persist between restarts.

## Redis

Redis is an in-memory key-value store. Every instance of a service has access to the same Redis key-value store similar
to how services might have a database (or MongoDB). All frontend services are given access to a namespaced prefixed that
matches the service name. e.g. `my-service` will have access to everything in Redis that is prefixed with `my-service`.

If your service does not require a session cache to be shared between instances or if you don't require Redis, you can
disable setting `SESSION_CACHE_ENGINE=false` or changing the default value in `src/config/index.js`.

## Proxy

We are using forward-proxy which is set up by default. To make use of this: `import { fetch } from 'undici'` then
because of the `setGlobalDispatcher(new ProxyAgent(proxyUrl))` calls will use the ProxyAgent Dispatcher

If you are not using Wreck, Axios or Undici or a similar http that uses `Request`. Then you may have to provide the
proxy dispatcher:

To add the dispatcher to your own client:

```javascript
import { ProxyAgent } from 'undici'

return await fetch(url, {
  dispatcher: new ProxyAgent({
    uri: proxyUrl,
    keepAliveTimeout: 10,
    keepAliveMaxTimeout: 10
  })
})
```

## Local Development

### Setup

Install application dependencies:

```bash
npm install
```

### Development

To run the application in `development` mode run:

```bash
npm run dev
```

The `dev` scripts set `STATIC_CACHE_TIMEOUT=0`, so the browser checks every
stylesheet and script with the server on each page load. Their names carry no
content hash in development, as they do in a production build, so with the
one-week default a browser would keep showing a stylesheet from before a
change until the page was hard-refreshed.

### Production

To mimic the application running in `production` mode locally run:

```bash
npm start
```

### Npm scripts

All available Npm scripts can be seen in [package.json](./package.json)
To view them in your command line run:

```bash
npm run
```

### Editing the words on the pages

`npm run content-editor` starts a local editor, at http://localhost:3010, in
which a content designer edits the words of the service's pages and its error
messages, seeing each page as the service draws it. Claude then opens a pull
request with the changed files. The steps, and how it works, are in
[docs/content-editor.md](docs/content-editor.md).

### Exporting the error messages

Every message a customer can see when the service refuses something lives in
`src/server/common/error-text/error-text.yaml`. To review them as a table:

```bash
npm run export:error-text
```

This writes `export/error-messages-<date>-<HHmmss>-<branch>-<commit>` as
`.xlsx`, `.csv` and `.html`: the time is UTC, and a run in GitHub Actions adds
`-run<run ID>`, as in
`error-messages-2026-11-11-143005-main-ab640af-run43044358011.xlsx`.

Each file has a row for every entry in the file. Each of the backend's error
codes, such as `VALIDATION_UNAVAILABLE`, is one row: the `upload.errors` and
`edit` entries, a code met in both as one row. The drop-out page's words for a
code it has no entry for, `upload.fileProblem`, has a row of its own. Every
other entry has a row by its place in the file: the upload
page's `fileCheck` messages, such as `fileCheck.timedOut`, the drop-out page's
other words, such as `upload.page.title`, and the `common`, `forms`, `pages`,
`habitat` and `actions` entries.

A row gives:

- each part of the message, in its own column, as the user sees it: a link by
  its text, with where it goes in Links. A drop-out page error gives its H1
  (Page heading), its subheading, its body for one habitat and its body for
  several (Body (several)). A wording given as options says when each after
  the first is used, as "If {ref} is not known:";
- its status: Final, Awaiting UCD or Needs content, from the entry's `wording`
  field;
- Shown instead: what the user sees in place of words an entry has yet to
  have: the error page a refused change made on screen shows, with its words;
- what its `{values}` are filled in with, and a link to its line in the file.

Each CSV row ends with the date, branch and commit it was read from, and the
groups of rows exported. The file is
checked as the server checks it at start-up, so the export refuses a file the
server would. `-- --out DIR` writes elsewhere, and `-- --help` lists the
options.

The Error Messages Export workflow runs the export on every pull request to
`main`, on every push to `main`, and on demand from the Actions tab for the
branch picked there. Each run keeps the three files as one
`error-messages-export` artifact for 90 days, and its summary counts the error
IDs with each status and links to the artifact. A pull request's run exports
the wording on the pull request's branch, and links each row to its line at
the branch's head commit. It is not a required check, so it never holds up a
merge.

A pull request's summary also says what it changes in the wording, against the
commit its branch left `main` at, and so does a push to `main`'s, against
`main` as it was before the push, so each merge's run says what it changed. A
run on demand has nothing to compare with. The comparison gives the error IDs
added and removed, with their
words, a before and after for each part of a message it changes, and each
status it moves. Errors changed alike, such as every error showing a reworded
shared fallback, share one table. The
Export the error messages step's log
gives the same as plain text, so the changes show without opening the
summary. To see the same locally, add `-- --base REF`, naming the
commit your branch left `main` at:
`npm run export:error-text -- --base "$(git merge-base origin/main HEAD)"`.
Naming `origin/main` itself would show a change merged to `main` since as your
branch undoing it.

#### The error messages Confluence page

The [BNG Metric Service Error Codes](https://eaflood.atlassian.net/wiki/spaces/BMD/pages/6649710070/BNG+Metric+Service+Error+Codes)
page in Confluence is generated from `error-text.yaml`: edits made there are
overwritten. It shows:

- the date, branch and commit it was generated from;
- the **content design check**: each row of UCD's content design sheet (a
  Google Sheet, their master copy of the checked wording) compared with the
  service's words for its error ID, with a coloured check. The sheet has three
  tabs, read by name, and the page a table for each:

  | Tab                   | Holds                                                                                                                                         | Compared by                                              |
  | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
  | `Service error codes` | the backend's error codes, and the drop-out page's shared pages                                                                               | H1, H2, Bodytext, Bodytext (Plural)                      |
  | `Form errors`         | each form's errors (`forms.*`), and the errors of edits made on screen                                                                        | Error summary, Inline message                            |
  | `Page errors`         | whole pages (`pages.*`), the file check (`fileCheck.*`), `common.*`, a habitat's Errors panel (`habitat.*`) and its Actions row (`actions.*`) | Page title (H1), Bodytext, Error summary, Inline message |

  A row is named by its row number in its tab, as the sheet has no ID column.
  The checks are:

  | Check                  | Means                                                                    |
  | ---------------------- | ------------------------------------------------------------------------ |
  | Matches                | the service shows the sheet's words                                      |
  | Differs                | the service's words differ, and are not yet Final                        |
  | Differs from Final     | the words differ, but the entry is Final: the YAML or the sheet is wrong |
  | Not in service         | the sheet names an ID the service does not have                          |
  | Not in sheet           | the service has a message the tab it belongs in does not                 |
  | No wording in sheet    | the sheet's row gives no words, and the service has some                 |
  | Duplicate row          | the tab has the ID on an earlier row                                     |
  | No error code in sheet | the sheet's Code column names no ID                                      |
  | Sheet not read         | the sheet could not be read, so nothing was compared                     |

  A row that says "n/a" in each part matches a message the service has no
  words for in that tab, such as an edit made on screen in the
  `Service error codes` tab. A code can be in more than one tab, such as an
  edit's code in both the service and form tabs: each tab compares its own
  parts.

  Only the parts that differ are shown, the sheet's words beside the
  service's. Capitals, spelling and punctuation count;
  a full stop at the end, the names of `{values}` and how links are written do
  not;

- every error message in `error-text.yaml` is in one of those tables: each
  tab's rows first, then the messages that belong in it and that it lacks,
  each with its words;
- below it, the wording the drop-out page is built from, in a table of its
  own with an explanation: `upload.page` and `upload.names`. These are not
  errors but the pieces the drop-out page puts an error's message together
  from, such as its Back link or how it names a habitat. They are not compared with
  the sheet, and are left out of the workbook made for it, but are in the
  `.xlsx` and `.csv` of every message;
- the `.xlsx` and `.csv` files of every message, attached, each replacing the
  last run's;
- `content-design-sheet-layout.xlsx`: the page's tables, a tab each, laid out
  in each tab's own columns, in its order, holding the service's current
  wording in full, then the row in the sheet, the check, the parts that
  differ, the status, where each message is shown and a link to its entry.
  The Check column has the same label as the page, to filter on, and each row
  is filled in its label's colour on the page. A `Key` tab gives each label's
  colour and count. Its rows can be copied into a working copy of the sheet.

  Earlier runs attached the check as `content-design-check.csv` and
  `content-design-sheet-layout.csv`. Publishing only adds or replaces the
  files above, so delete those two from the page's attachments by hand, once:
  they are no longer updated.

The Error Messages Export workflow publishes it on each push to `main`. The
page keeps a fingerprint of what it shows, and a run that would show the same
leaves it alone, so the page gets a new version only when the wording, the
sheet's comparison or the page itself changes. To publish it at any other
time, such as after the sheet changes, run the workflow from the Actions tab
on `main` with **publish** ticked: that publishes whatever the page shows. Any
other branch leaves the page as it is.

The publish job runs in the `confluence` GitHub environment, so a branch with
a changed workflow cannot read its secrets. In the repository's settings:

1. Create a `confluence` environment.
2. Set its deployment branches to `main` only.
3. Add these as secrets of that environment, not as repository secrets:

| Secret                     | What it is                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| `CONFLUENCE_EMAIL`         | the Atlassian account the page is published as                                                      |
| `CONFLUENCE_API_TOKEN`     | that account's [API token](https://id.atlassian.com/manage-profile/security/api-tokens)             |
| `CONTENT_DESIGN_SHEET_URL` | the content design sheet's URL, as opened in a browser at any tab, shared with anyone with the link |

The sheet's URL is a secret because this repository is public. For the same
reason the sheet's words go to Confluence alone, never to the run's log,
summary or artifacts. Without the sheet the page is still published, and says the sheet was not
compared. When the sheet is given but cannot be read, the page is left as it
is, so a moment's outage does not lose its comparison, and the run's summary
says why; a run on demand with **publish** ticked publishes it anyway.

To see the page, and the check, before a fix is merged:

```bash
CONTENT_DESIGN_SHEET_URL='<the sheet URL>' npm run publish:error-text -- --dry-run out
```

This writes the page's body (`confluence-page.xml`) and its files into `out`,
and publishes nothing. In `content-design-sheet-layout.xlsx`, filter each
tab's Check column to the red and yellow rows for a list to work through, each
with a link to its entry in `error-text.yaml`.

When the comparison finds a change that leaves wording unfinished, an error
added that is not Final, or one whose status moves back, as from Final to
Awaiting UCD, the run warns of it with a GitHub annotation on that entry's line
of `error-text.yaml`. It shows beside the line in a pull request's Files
changed, and on the run. GitHub keeps only 10 warnings from a step, so past 9
the tenth says how many more there are; the run's summary and log list every
change. It warns of nothing that was unfinished before the change, and never
fails the run.

### Update dependencies

To update dependencies use [npm-check-updates](https://github.com/raineorshine/npm-check-updates):

> The following script is a good start. Check out all the options on
> the [npm-check-updates](https://github.com/raineorshine/npm-check-updates)

```bash
ncu --interactive --format group
```

### Formatting

#### Windows prettier issue

If you are having issues with formatting of line breaks on Windows update your global git config by running:

```bash
git config --global core.autocrlf false
```

## Docker

### Development image

> [!TIP]
> For Apple Silicon users, you may need to add `--platform linux/amd64` to the `docker run` command to ensure
> compatibility fEx: `docker build --platform=linux/arm64 --no-cache --tag bng-metric-frontend`

Build:

```bash
docker build --target development --no-cache --tag bng-metric-frontend:development .
```

Run:

```bash
docker run -p 3000:3000 bng-metric-frontend:development
```

### Production image

Build:

```bash
docker build --no-cache --tag bng-metric-frontend .
```

Run:

```bash
docker run -p 3000:3000 bng-metric-frontend
```

### Docker Compose

A local environment with:

- Localstack for AWS services (S3, SQS)
- Redis
- MongoDB
- This service.
- A commented out backend example.

```bash
docker compose up --build -d
```

### Dependabot

We have added an example dependabot configuration file to the repository. You can enable it by renaming
the [.github/example.dependabot.yml](.github/example.dependabot.yml) to `.github/dependabot.yml`

### SonarCloud

Instructions for setting up SonarCloud can be found in [sonar-project.properties](./sonar-project.properties).

## Security

CSRF protection is enabled globally via [`@hapi/crumb`](https://github.com/hapijs/crumb).
See [docs/csrf.md](docs/csrf.md) before adding forms or state-changing routes —
it covers the `appForm` macro, the `primeCrumb` test helper, when to disable
crumb, and a PR review checklist.

Authentication (OIDC via Defra Identity) is documented in
[docs/authentication.md](docs/authentication.md).

### Secret scanning

This repo scans for secrets at three independent layers — a real credential has to slip past all three to reach `main`:

| Layer        | When         | What runs                                                 |
| ------------ | ------------ | --------------------------------------------------------- |
| pre-commit   | `git commit` | `gitleaks protect --staged` on the staged diff (< 200ms)  |
| pre-push     | `git push`   | `gitleaks detect` on `@{u}..HEAD` (catches `--no-verify`) |
| CI (PR-gate) | every PR     | `gitleaks-action` + `trufflehog --only-verified`          |

`npm install && npm run postinstall` — `.npmrc` sets `ignore-scripts=true` (see below), so the `postinstall` script that configures `husky` no longer fires automatically and has to be run once by hand. It also runs `scripts/install-gitleaks.mjs`, which downloads a pinned gitleaks binary into `node_modules/.gitleaks/bin/` (verifies SHA-256; reuses any system `gitleaks` already on `PATH`). No `brew install` needed.

#### Why `ignore-scripts`

`ignore-scripts=true` in `.npmrc` blocks npm from auto-running preinstall/install/postinstall/prepare scripts for this package and every dependency — the mechanism behind npm supply-chain worms (e.g. Shai-Hulud) that execute arbitrary code the moment a compromised package is installed. It applies uniformly to local installs, CI, and Docker builds, since all three read this committed `.npmrc`.

Scripts run explicitly via `npm run <name>` (like `postinstall` above) are unaffected — only npm's automatic triggering during install is disabled. If a dependency genuinely needs its own install script to function (e.g. to build a native addon), run it for just that package with `npm rebuild <package>`, or override for a single command with `npm install --ignore-scripts=false`. Note the override and its justification in the PR, and record any standing exception in Confluence.

If the download fails (firewall/offline), fall back to a system install:

```bash
brew install gitleaks            # macOS
sudo apt install gitleaks        # Debian/Ubuntu
choco install gitleaks           # Windows
```

**Allowlisting a false positive:** edit `.gitleaks.toml` and open a PR — reviewers must approve the widening.

**Emergency bypass:** `git commit --no-verify` / `git push --no-verify`. CI still scans the PR and blocks the merge.

## Licence

THIS INFORMATION IS LICENSED UNDER THE CONDITIONS OF THE OPEN GOVERNMENT LICENCE found at:

<http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3>

The following attribution statement MUST be cited in your products and applications when using this information.

> Contains public sector information licensed under the Open Government license v3

### About the licence

The Open Government Licence (OGL) was developed by the Controller of Her Majesty's Stationery Office (HMSO) to enable
information providers in the public sector to license the use and re-use of their information under a common open
licence.

It is designed to encourage use and re-use of information freely and flexibly, with only a few conditions.
