# Content editor

The content editor lets a content designer change the words on the service's
pages without editing templates or code. It shows each page as the service
draws it, outlines every word that can be changed, and saves changes to the
files the words are kept in. Claude then opens a pull request with the
changed files, and a developer reviews and merges it.

It runs on the content designer's own computer. It is not part of the deployed
service.

For content designers:

- [Set up once](#set-up-once)
- [Change some words](#change-some-words)
- [Using the editor](#using-the-editor)
- [Words that are not in the editor](#words-that-are-not-in-the-editor)

For developers:

- [Reviewing a content pull request](#reviewing-a-content-pull-request)
- [The content files](#the-content-files)
- [How the editor works](#how-the-editor-works)
- [The drop-out page's examples](#the-drop-out-pages-examples)
- [Checks](#checks)
- [Developer tasks](#developer-tasks)
- [Files](#files)

## Set up once

1. Install [Node 24](https://nodejs.org/en/download) and
   [Claude Code](https://claude.com/claude-code).
2. Get access to the
   [bng-metric-frontend](https://github.com/DEFRA/bng-metric-frontend)
   repository on GitHub, and sign in to GitHub on your computer
   (`gh auth login`). A developer can help with this.
3. Get a copy of the repository, and install it:

   ```bash
   git clone https://github.com/DEFRA/bng-metric-frontend.git
   cd bng-metric-frontend
   npm ci
   npm run build:frontend
   ```

Claude can do step 3 for you: ask it to "clone DEFRA/bng-metric-frontend, then
run npm ci and npm run build:frontend in it".

## Change some words

1. **Get the latest version.** Open Claude Code in the `bng-metric-frontend`
   folder and ask:

   > Get the latest main, and run npm ci and npm run build:frontend.

2. **Start the editor.** Run this, then open <http://localhost:3010>:

   ```bash
   npm run content-editor
   ```

   It takes about 10 seconds to start, as it draws every page to find where
   each of its words is shown.

3. **Change the words, and select Save changes.** The editor says which files
   it wrote. You can change several pages before you save.
4. **Ask Claude to open the pull request:**

   > Open a pull request with my content changes. Follow "The content pull
   > request" in docs/content-editor.md.

5. **A developer reviews and merges it.** One approval is needed. The change
   goes out with the next release. A change to an error message also updates
   the list of error messages in Confluence.

### The content pull request

What Claude does when a content designer asks for a pull request:

- Start a branch from the latest `main`, named `content/<short-description>`,
  such as `content/upload-page-heading`.
- Commit only the changed content files:
  `src/server/common/page-content/pages/*.yaml` and
  `src/server/common/error-text/error-text.yaml`. If anything else has
  changed, leave it out, and say so.
- Run `npx vitest run src/server/common/page-content src/server/common/error-text src/server/error-file scripts/content-editor`.
  A page's own test can also check its words. If one fails only because it
  expects the old words, say so in the pull request, for the developer to
  update.
- Give the pull request a title that starts with "Content:", such as "Content:
  make the upload page's heading shorter".
- In its description, list each changed page, with the old words and the new
  words of each change.
- Do not merge it. A developer does.

## Using the editor

1. Choose a page on the left.
2. Choose what the page shows, above it: signed in or out, an error, a problem
   with the file, and so on.
3. Select any outlined words in the page. Their field opens on the right. Or
   find the field in the list on the right.
4. Type. The page changes within a second.
5. If the words break a rule, such as leaving out a value the page fills in,
   the editor says what is wrong. The page keeps showing the last words with
   no problems, and nothing can be saved until the problem is fixed.
6. Select **Save changes**. It saves the changes on every page.

**Undo**, under a field, puts back its saved words. **Discard all changes**
does so for every page. A page with changes has "Not saved" beside its name.
Changes are kept as you move between pages, and lost if the editor stops.

Everything can be done with the keyboard. The first two links on the page skip
to the words and to Save changes.

### The words panel

- **The page's own words** come first, in the order of their file.
- **Error messages** are folded into groups. The ones the page shows now are
  open.
- **Shared with other pages** has words more than one page uses, such as the
  footer's links. A change to them changes every page that shows them.
- **Values the page fills in**, such as `{units}`, are listed under a field,
  and shaded blue in the page. Keep them in the words.
- **Where words are shown.** Under each field are links to what else shows it:
  another state of the page, or another page. Some words cannot be seen on the
  page, and the editor says where they are: in the browser's tab, in a list,
  or read out by screen readers.
- **Interim wording** has not been reviewed by UCD. A hint says so.

### Links

Some fields can have a link, written `[link text](address)`. In an error
message, the address is a name: `upload`, `home` or `metric-tool`. The field's
hint says which it can use.

### The page for a refused file

A file can be refused for 75 problems, in any mix. No words depend on the mix,
so the editor shows one problem at a time, and six ways the whole page can be
laid out. **Habitats affected** shows a problem with one habitat or several, as
its words can differ. A section heading, such as "Habitat parcels", is one
field, though it is above many problems.

## Words that are not in the editor

- **The project's data, and the metric's own names:** habitat types,
  conditions, multipliers, sizes and dates, and phrases made from numbers,
  such as "8 years".
- **GOV.UK's own words:** the header and footer, "Skip to main content", "Menu",
  and the "Error:" and "Success" that come with its components.
- **The service's name**, which is a setting (`serviceName` in
  `src/config/config.js`).

A developer changes these.

## Reviewing a content pull request

- Only content files change: `pages/*.yaml` and `error-text.yaml`.
- The checks pass. If a page's test or a journey test looks for the old words,
  update it in the same pull request.
- The description's old and new words match the change.

One approval is enough. Then merge it as any other pull request.

## The content files

The words are in YAML files in `src/server/common/page-content/pages/`: one
for each page, and one for each part that several pages share, such as
`layout.yaml` and `cookie-banner.yaml`. What the service says when it refuses
something is in `src/server/common/error-text/error-text.yaml`.

```yaml
# Content for the project summary page.
title: Project summary
route: /projects/{id}/project-summary
fields:
  heading:
    label: Page heading
    text: Project summary
  body:
    label: Page body
    hint: Each block is a paragraph, a bulleted list, inset text or a warning.
    placeholders: [projectName]
    blocks:
      - paragraph: Check the details of {projectName}.
      - bullets:
          - the baseline
          - the post-intervention habitats
```

| Key            | What it is                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| `title`        | The file's name in the editor                                                                                        |
| `route`        | Where the words are in the service                                                                                   |
| `chosenBy`     | For a file of variants, what the service picks one by, such as "the flag's code"                                     |
| `fields.<key>` | One field. The key is what the template and the code use: `content.heading`. It cannot be a Nunjucks word, as `none` |
| `label`        | The field's name in the editor                                                                                       |
| `hint`         | Help shown under the label                                                                                           |
| `text`         | One line of words                                                                                                    |
| `blocks`       | A list of blocks, each one of `paragraph`, `bullets`, `inset` or `warning`. A field has `text` or `blocks`, not both |
| `placeholders` | The values the page fills in, written `{name}` in the words                                                          |

### Wording rules

`checkPage` in `page-content.js` checks these: in the editor as someone types,
and in the service as it starts, so a broken file cannot reach users.

- Plain text only. A page shows the words as typed: `<b>` shows as `<b>`.
- A field can only use the `{names}` in its `placeholders`, and must keep every
  one of them.
- A block can hold one link. A text field cannot, as it often goes in a button
  or a label.
- A link goes to an `https://` address, or to a page of the service, such as
  `/cookies`.

### How the service reads them

- A template asks for a file's words with
  `{% set content = pageContent('home', { name: value }) %}`, then shows
  `{{ content.heading }}`. The words and the values are escaped already, and a
  blocks field comes as GOV.UK markup.
- A controller or helper reads one text field with
  `pageText('home', 'pageTitle')`, or
  `pageText('common', 'units', { units: '1.50' })`. It throws if a value is
  missing.
- Words shown by the browser's own scripts are given to them by the page, in a
  `data-` attribute.
- The files are read once, as the service starts.

## How the editor works

The editor is a Node process that runs the service inside itself, with a
stand-in for the backend that answers with example projects. Every preview is
the service's own answer to a request, so nothing about a page is described
twice.

- **Finding the words (`tokens.mjs`).** Before the service loads, the editor
  puts a token in place of every field's words: characters no words use, that
  name the field. The service's own code and templates put the tokens wherever
  they put words, and fill in the values. Once the page is drawn, the editor
  replaces each token with the field's words as they are now, outlined where
  the page can hold an outline. So the service has no code for the editor's
  sake.
- **Holding the words (`contents.mjs`).** It keeps each file as saved and as
  edited, checks each edit with the files' own checks, and writes only the
  fields that changed, keeping the files' comments and layout.
- **Error messages (`error-text-fields.mjs`, `error-text-file.mjs`).** Every
  line of words in `error-text.yaml` is a field, found by walking the file, so
  a new message is in the editor with no more work. A line the file uses in
  several places is one field.
- **Pages (`views.mjs`).** Each view is a page, the content files that are its
  own, and its states: a request to make of the service, with the project, the
  session and the backend's answers it needs.
- **Where words are shown.** As it starts, the editor draws every state of
  every view and notes the fields in each.
- **The editor's page (`client/`)** is plain HTML, CSS and JavaScript modules,
  with no build step.

It listens on `127.0.0.1` only, answers only to `localhost`, and takes changes
only as JSON, so another site open in the browser cannot use it.

| Option                               | What it does                                                                                                               |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `npm run content-editor -- --record` | Records the backend's errors first. See [The drop-out page's examples](#the-drop-out-pages-examples)                       |
| `CONTENT_EDITOR_PORT=3020`           | Listens on another port. The default is 3010                                                                               |
| `HARNESS_DIR`, `BNG_BACKEND_DIR`     | With `--record`: where bng-metric-harness and bng-metric-backend are, when they are not checked out beside this repository |

Restart the editor after changing a template, the service's code or a content
file by hand.

## The drop-out page's examples

The page for a refused file shows the errors the backend gives. To show what a
user sees, the editor uses the errors the backend gave for
bng-metric-harness's example GeoPackages, kept in
`scripts/content-editor/sample-errors.json`. A problem no example file shows
gets made-up habitats, and the line above the page says so.

- **Recording them:** `npm run content-editor -- --record` uploads each
  example file the service should refuse through the backend's own upload
  code, in process, and writes their errors to `sample-errors.json`. Then it
  starts the editor. `node scripts/content-editor/record-sample-errors.mjs`
  records without starting it.
- **What it needs:** the harness and the backend checked out beside this
  repository, and the backend installed (`npm ci`), usually on `main`. The
  editor warns when it is not.
- **When it fails**, the editor says why and starts with the errors last
  committed.
- **When to record:** when the backend's errors or the example files change.
  Commit the new `sample-errors.json` on purpose, not with a wording change.

## Checks

These run with the service's tests, so a content pull request is checked like
any other.

- `page-content.test.js` fails when a content file breaks a wording rule, or a
  template uses a field its file does not have.
- `scripts/content-editor/views.test.js` fails when a field is on no page, and
  names its file and the field. Either nothing uses it, and it should go, or
  its page needs an example that shows it.
- The same test fails when a page in the editor differs from the page the
  service draws.
- The tests of `error-text.yaml` and the drop-out page check their parts.

## Developer tasks

A developer changes a page and its content file together, in the same pull
request.

| Change                                              | What to do                                                                                                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| New words on a page                                 | Add a field to the page's file, and use `content.<field>` in the template or `pageText` in the code. If they show only sometimes, add a state to `views.mjs` |
| Words removed                                       | Remove the field and its use                                                                                                                                 |
| New page                                            | Add `pages/<page>.yaml` and use it in the page. Add a view to `views.mjs`                                                                                    |
| New error message                                   | Add it to `error-text.yaml`, and a state that shows it to its page's view. A problem with a file needs no state: each entry in `upload.errors` is one        |
| Error message no page can show                      | Remove it, or explain it in a view's `extra`                                                                                                                 |
| New kind of block (for example details, or a table) | Add it to the block schema and `blockHtml` in `page-content.js`, and to `BLOCK_TYPES` in `client/blocks.js`                                                  |
| New value filled in by the page                     | Add it to the field's `placeholders`, and pass it to `pageContent` or `pageText`                                                                             |

## Files

| File                                                                   | What it is                                                              |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `src/server/common/page-content/pages/*.yaml`                          | The content files                                                       |
| `src/server/common/page-content/page-content.js`                       | The schema, the wording rules, `pageContent` and `pageText`             |
| `src/server/common/error-text/error-text.yaml`                         | The error messages                                                      |
| `scripts/content-editor/server.mjs`                                    | Starts the editor                                                       |
| `scripts/content-editor/editor.mjs`                                    | The web server: the editor's page, previews, and edits                  |
| `scripts/content-editor/contents.mjs`                                  | The words as saved and as edited                                        |
| `scripts/content-editor/tokens.mjs`                                    | Finding fields in a drawn page                                          |
| `scripts/content-editor/error-text-fields.mjs`                         | `error-text.yaml` as fields                                             |
| `scripts/content-editor/error-text-file.mjs`                           | Writing words into `error-text.yaml`                                    |
| `scripts/content-editor/preview.mjs`                                   | Drawing the views                                                       |
| `scripts/content-editor/views.mjs`                                     | The pages and their states                                              |
| `scripts/content-editor/form-states.mjs`, `habitat-details-states.mjs` | The states of the pages with forms, and of the habitat details pages    |
| `scripts/content-editor/state-requests.mjs`                            | What the states share                                                   |
| `scripts/content-editor/file-refused.mjs`                              | The drop-out page's states                                              |
| `scripts/content-editor/example-projects.mjs`                          | The projects the pages show                                             |
| `scripts/content-editor/service.mjs`                                   | The service, run inside the editor (`service-env.mjs` has its settings) |
| `scripts/content-editor/record-sample-errors.mjs`                      | Recording the backend's errors into `sample-errors.json`                |
| `scripts/content-editor/client/`                                       | The editor's page                                                       |
