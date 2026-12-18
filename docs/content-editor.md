# Content editor (spike)

The content editor lets a content designer change the words on the service's
pages without editing templates or code. It shows each page as the service
draws it, outlines every word that comes from a content file, and saves
changes back to those files. Getting a change into the service is then a pull
request, which Claude can open.

It is a spike, to show the content and UCD team how this could work. It is not
finished, and it is not part of the deployed service. It covers:

- four pages: Home, Manage projects, Name your project and About
- the trading summary, and the orange flags
- the form error messages and the drop-out page (File refused), from
  `error-text.yaml`

Contents:

- [Set up and run it](#set-up-and-run-it)
- [Using the editor](#using-the-editor)
- [What the editor shows](#what-the-editor-shows)
- [How it is designed](#how-it-is-designed)
- [The drop-out page's examples](#the-drop-out-pages-examples)
- [Checks](#checks)
- [Developer tasks](#developer-tasks)
- [Files](#files)
- [Not done in the spike](#not-done-in-the-spike)

## Set up and run it

You need Node 24 (see `.nvmrc`) and this repository installed with `npm ci`.

```bash
npm run build:frontend   # once, and again after the styles change
npm run content-editor   # then open http://localhost:3010
```

| Option                               | What it does                                                                                                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run content-editor -- --record` | Before starting, records the backend's errors for the example GeoPackages, for the drop-out page's examples. Without it, the editor uses the errors last committed. See [The drop-out page's examples](#the-drop-out-pages-examples) |
| `CONTENT_EDITOR_PORT=3020`           | Listens on another port. The default is 3010                                                                                                                                                                                         |
| `HARNESS_DIR`, `BNG_BACKEND_DIR`     | With `--record`: where bng-metric-harness and bng-metric-backend are, when they are not checked out beside this repository                                                                                                           |

The editor needs no backend, database or sign-in to run: each page's data is
made up (see [States](#states)). Only `--record` needs the harness and the
backend.

It listens on `127.0.0.1` only, so no other computer can reach it. It has no
sign-in of its own, as it runs on the content designer's own computer.

The editor reads the content files when it starts and after each save. Restart
it after changing a content file by hand, a template or `scenarios.mjs`: it
compiles the templates once, when it starts.

## Using the editor

1. Choose a page on the left.
2. Choose what the page shows, above it: signed in or out, an error, a
   problem with the file, and so on. See [States](#states).
3. Click any outlined words in the page. The field for them opens on the
   right. Or find the field in the list on the right.
4. Type. The page changes as you type.
5. If the words break a rule, such as removing a value the page fills in, the
   editor says what is wrong and will not save until it is fixed. The page
   keeps showing the last words with no problems.
6. Select **Save changes**. The editor writes the changed files and says which.
   **Discard** puts back the words last saved.
7. Ask Claude to open a pull request with the changed files. The usual checks
   and review run on it.

A page with changes not saved has a red dot beside its name. Changes are kept
while the editor runs, so you can move between pages before saving, but they
are lost if it stops.

## What the editor shows

### The page

The page is drawn by the service's own templates, with the GOV.UK styles, so
it looks as it does in the service.

- Every word from a content file has a dashed outline. Hovering highlights it,
  and clicking opens its field.
- A value the page fills in, such as the service's name, is shaded blue. It is
  not part of the words: the field holds `{serviceName}` in its place.
- Words that come from another file, such as a form's error message on the
  Name your project page, open in the same place.
- Links and buttons in the page do nothing, so clicking always edits.

### States

A page often looks different in different situations: signed in or out, with
projects or none, with an error. Each of these is a state, and the controls
above the page choose which one is shown. Each control is labelled with the
choice it makes, such as **Error shown** or **Problem shown**.

- A page with up to five states has a button for each.
- A page with more has a list, grouped, with a search box. The drop-out page
  lists its 80 states by section heading.
- A page can have a second choice beside it. The drop-out page has **Habitats
  affected**: one or several.
- A line under the controls says where a state's data comes from, when it
  matters, such as the example GeoPackage it shows.

| Page                      | States                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| About the service         | One                                                                                          |
| Home                      | Signed out, Signed in                                                                        |
| Orange flags              | One flag, Several flags, Every flag                                                          |
| Name your project         | No error, Left blank, Too long, Invalid characters                                           |
| Manage projects           | With projects, No projects                                                                   |
| Trading summary           | Trading rules not met, Trading rules met, Not calculated (from the published worked example) |
| File refused              | Five page layouts and each of the 75 problems, each with one habitat or several              |
| Other form error messages | None yet: the forms they belong to are not in the editor                                     |

### The fields

The panel on the right lists every field of the page, in the order of its
file.

- **A text field** is one line of words. Long words get a bigger box.
- **A blocks field** is a list of blocks: paragraph, bulleted list (one bullet
  on each line), inset text or warning. Each block can be changed to another
  kind, moved up or down, or removed, and blocks can be added.
- **Hints** under a field's name say what it is for, whether it can hold a
  link, and whether its wording is interim (not yet reviewed by UCD).
- **Values the page fills in** are listed under the field as chips, such as
  `{serviceName}`. Keep them.
- **Where it is shown.** Under each field, the editor lists the states that
  show it. A field the current state does not show is greyed, with links to
  the states that do. A field no state shows says "No example shows this
  yet".
- **Groups.** Fields from another file are under a heading of their own, such
  as the form error messages on Name your project. The drop-out page's fields
  are folded into groups (the page, section headings, then each problem).
  Only the groups with words on the page as shown, and the one being edited,
  are open.
- **Variants.** When the service picks which of a file's fields to show, such
  as an orange flag by its code or a problem by what was wrong with the file,
  a note says what picks it.

## How it is designed

### The content files

The words of each page are in one YAML file, in
`src/server/common/page-content/pages/`, named for the page. There is no
Markdown and no HTML: each field has a type, and the template decides the
markup.

```yaml
# Content for the about page. Edit with `npm run content-editor`, or here by hand.
title: About the service
route: /about
fields:
  pageTitle:
    label: Browser tab title
    text: About
  heading:
    label: Page heading
    text: About this service
  body:
    label: Page body
    hint: Each block is a paragraph, a bulleted list, inset text or a warning.
    placeholders: [serviceName]
    blocks:
      - paragraph: Use {serviceName} to work out the biodiversity value of a development site.
      - bullets:
          - a GeoPackage of the site's habitats before the development
          - a GeoPackage of the habitats you plan to create or enhance
      - inset: The service follows the [Statutory Biodiversity Metric](https://www.gov.uk/…).
      - warning: Your project is not submitted to the local planning authority until you send it.
```

| Key            | What it is                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `title`        | The page's name in the editor                                                                                                        |
| `route`        | Where the page is in the service, shown in the editor                                                                                |
| `chosenBy`     | For a file of variants, what the service picks one by, such as "the flag's code". The checks do not ask for each to be in a template |
| `fields.<key>` | One field. The key is what the template and the code use: `content.heading`                                                          |
| `label`        | The field's name in the editor                                                                                                       |
| `hint`         | Help shown under the label                                                                                                           |
| `text`         | One line of words                                                                                                                    |
| `blocks`       | A list of blocks, each one of `paragraph`, `bullets`, `inset` or `warning`. A field has `text` or `blocks`, not both                 |
| `placeholders` | The values the page fills in, written `{name}` in the words                                                                          |
| `links`        | `true` lets a text field hold one link. Without it, only blocks can                                                                  |
| `group`        | The heading the editor shows the field under, with others of the same group                                                          |

### Wording rules

The same rules as `error-text.yaml`. `checkPage` in `page-content.js` checks
them: in the editor as you type, and in the service when it reads the files.

- Plain text only. A page shows the words as typed: `<b>` shows as `<b>`.
- `{braces}` are filled in by the page. A field can only use the names in its
  `placeholders`, and must keep every one of them.
- `[link text](address)` is a link. A block can hold one. A text field cannot,
  as it often goes in a button or a label, unless it says `links: true`, and
  then it can hold one.
- The service reads every file as it starts, and does not start if a file
  breaks a rule, so a broken file cannot reach users.

### How the service reads them

- A template asks for its page's words with
  `{% set content = pageContent('about', { serviceName: serviceName }) %}`,
  then shows `{{ content.heading }}` or `{{ content.body }}`.
- `pageContent` fills in the values and escapes every word and value itself.
  A text field comes as its words, a blocks field as GOV.UK markup
  (`govuk-body`, `govuk-list--bullet`, `govuk-inset-text`,
  `govuk-warning-text`). So a template shows them as they are, with no
  `| safe`.
- A controller reads a text field with `pageText('about', 'pageTitle')`: for
  a tab title, or for words chosen in code, such as the trading summary's Met
  and Not met tags.
- A file of variants is read whole: `allPages()['orange-flags']`.
- The files are read once, as the service starts.

### Words that show only sometimes

The code decides what shows; the files hold only the words. Each variant is a
field of its own, and the editor has a state that shows it.

- **A page's states.** The trading summary's tags and its "not calculated"
  message are fields of `trading-summary.yaml`, and the editor has a state for
  each.
- **Variants picked by a value.** `orange-flags.yaml` has a field for each
  flag code, and its `chosenBy` says so.
- **A form's error messages** are in the `forms` section of
  `src/server/common/error-text/error-text.yaml`, keyed by field, then by rule.
  The editor shows them with the page they appear on: Name your project shows
  its own words, then its error messages, and **Error shown** picks one. The
  messages of forms the editor has no page for yet are under "Other form error
  messages".
- **The drop-out page's words** are in the `upload` section of
  `error-text.yaml`: the page's own words, and the words of each of the 75
  problems a file can be refused for. A refused file can have any mix of
  problems, but no words depend on the mix: each problem has its own words,
  and the page groups them under their section headings. So the editor shows
  one problem at a time, plus five layouts: several problems, a problem that
  makes the project ineligible, a problem with the service, a problem with no
  words yet, and the page opened with no problems to show.

### error-text.yaml in the editor

The editor shows parts of `error-text.yaml` as pages of fields, and writes them
back without changing anything else in the file.

- **Forms:** a field for each rule of each form field, such as
  `projectName.required`.
- **Upload:** the page's own words, the words for a problem with none of its
  own yet, each section heading, and each problem's words: its page heading
  (service problems only), its words for one habitat, and its words for
  several.
- **Section headings** are repeated in the file on every problem under them:
  "Habitat parcels" is on 14. The editor shows each once, and writes it to
  every problem under it, so editing it cannot split a section in two.
- **Saving** replaces only the words of the entries that changed, where they
  are in the file. The comments, the order and the other entries stay as they
  are. An entry folded over lines (`>-`) stays folded at 80 characters, and
  new words longer than a line are folded the same way.
- **The file's own checks** (`parseErrorText`, and `checkDropoutCopy` for the
  upload section) must accept the result, or nothing is written and the
  editor shows why.

### The editor's own design

The editor is a small Node process in `scripts/content-editor/`, separate from
the service, run with `npm run content-editor`.

- **Server:** `server.mjs` uses `node:http`, with no framework. It loads the
  content files and the editor's parts of `error-text.yaml` into memory, keeps
  the content designer's changes as drafts beside them, and serves the editor
  (`editor.html`), the previews, and the GOV.UK styles from `.public/`.
- **Previews:** it draws each page with Nunjucks, set up with the service's
  template folders, filters and globals (as `src/config/nunjucks/nunjucks.js`
  does), so a page is drawn by the same templates. In the editor,
  `pageContent` gives the drafts, marked: each field is wrapped in an element
  that names its file and key. Words the service's own code lays out, such as
  the drop-out page's, carry invisible marks through that code, which the
  editor turns into the same markings when the page is drawn.
- **The browser side:** `editor.html` is one page with no build step. The
  preview is in an iframe, and the two talk with `postMessage`: a click on
  outlined words tells the editor which field, and the editor tells the
  preview which field to highlight. Typing sends the field's words to the
  server after a short pause. The server checks them, keeps them as the draft
  if they break no rule, and the editor redraws the preview.
- **Views:** each page in the editor is a view: a content file, and the
  fields of other files that show on it (`include` in `scenarios.mjs`), such
  as a form's error messages. Saving a view writes each of its files that
  changed. Discarding a view puts back only its own fields.
- **States:** `scenarios.mjs` gives each view its template and states. A
  state's data is an object, or a function of the drafts, so data made from
  words, such as an error message, uses the words being edited.
- **Where each field is shown:** the editor draws every state of every view
  and notes which fields each one shows. This takes about a third of a
  second.
- **Saving content files** uses the `yaml` library's document model, so a
  file's comments and layout are kept.

## The drop-out page's examples

The drop-out page shows the errors the backend gives for a refused file. To
show what a user sees, the editor uses the errors the backend gave for
bng-metric-harness's example GeoPackages, kept in
`scripts/content-editor/sample-errors.json`.

- **Recording them:** `npm run content-editor -- --record` uploads each
  example file the service should refuse through the backend's own upload
  code, in process, as the harness's `npm run test:uploads` does. It writes
  their errors to `sample-errors.json`, then starts the editor. It takes a few
  seconds. `node scripts/content-editor/record-sample-errors.mjs` records
  without starting the editor.
- **What it needs:** the harness and the backend checked out beside this
  repository, or named by `HARNESS_DIR` and `BNG_BACKEND_DIR`, and the backend
  installed (`npm ci`).
- **Which backend:** the errors are those of the backend's checked-out commit.
  The editor warns when that is not `origin/main`, as the errors may not be
  the ones users see, but records anyway.
- **When it fails** (no harness, no installed backend), the editor says why
  and starts with the errors last committed.
- **When to record:** when the backend's errors or the example files change.
  A new `sample-errors.json` changes the editor's examples, not the service,
  so commit it on purpose, not with a wording change by chance. It names the
  backend and harness commits it came from.

How the editor uses them:

- For each problem, it uses the example file that names the most habitats or
  layers with it. **One** shows the first of them. **Several** shows them as
  recorded or, when the file names only one, the same habitat with other refs
  or the same error for other layers.
- **Several problems** shows the example file with the most kinds of problem.
- About half the problems have no example file: service faults, and checks no
  example file fails yet. Those get made-up habitats, and the line above the
  page says so.

## Checks

`src/server/common/page-content/page-content.test.js` runs with the service's
tests, so a pull request from the editor is checked like any other. It fails
when:

- a content file breaks a wording rule
- a template uses a field its file does not have
- a file has a field no template or code uses (except a file of variants,
  which must be read whole)

The service's own tests for `error-text.yaml` and the drop-out page check
their parts.

## Developer tasks

When a page's layout changes or a new component is added, the developer
changes the page and its content file together, in the same pull request. The
content designer changes nothing: the editor reads the files, so a new field
or page shows up in it.

| Change                                              | What the developer does                                                                                                                                   |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New words on a page                                 | Add a field to the page's file, and use `content.<field>` in the template                                                                                 |
| Words removed                                       | Remove the field from the file and the template. The test fails on a field nothing uses                                                                   |
| New page                                            | Add `pages/<page>.yaml`, call `pageContent('<page>')` in its template, and add the page's template and states to `scenarios.mjs`                          |
| New state of a page                                 | Add it to the page's `states` in `scenarios.mjs`, with the data the template needs                                                                        |
| A form's error messages on its page                 | Add `include: [{ page: 'form-errors', field: '<field>' }]` to the page's scenario, and a state for each error                                             |
| New kind of block (for example details, or a table) | Add it to the block schema and `blockHtml` in `page-content.js`, and to `BLOCK_TYPES` in `editor.html`                                                    |
| New value filled in by the page                     | Add it to the field's `placeholders`, and pass it to `pageContent`                                                                                        |
| New problem on the drop-out page                    | Nothing in the editor: a new entry in `error-text.yaml`'s `upload.errors` shows up as a state. Add an example GeoPackage to the harness, and record again |

## Files

| File                                                  | What it is                                                                               |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `src/server/common/page-content/pages/*.yaml`         | The content files                                                                        |
| `src/server/common/page-content/page-content.js`      | The schema, the wording rules, and `pageContent`, `pageText` and `allPages`              |
| `src/server/common/page-content/page-content.test.js` | The checks                                                                               |
| `scripts/content-editor/server.mjs`                   | The editor's server: previews, drafts, saving, and `--record`                            |
| `scripts/content-editor/editor.html`                  | The editor's page                                                                        |
| `scripts/content-editor/scenarios.mjs`                | Each view's template, states and their data, and what it includes                        |
| `scripts/content-editor/form-errors.mjs`              | The `forms` section of `error-text.yaml` as fields                                       |
| `scripts/content-editor/upload-errors.mjs`            | The `upload` section as fields, the drop-out page's previews, and the choice of examples |
| `scripts/content-editor/error-text-file.mjs`          | Writing words into `error-text.yaml`, keeping the rest of the file                       |
| `scripts/content-editor/record-sample-errors.mjs`     | Recording the backend's errors for the example GeoPackages                               |
| `scripts/content-editor/sample-errors.json`           | The recorded errors                                                                      |
| `scripts/content-editor/previews/`                    | Templates for previews of parts of pages, such as the orange flags panel                 |

## Not done in the spike

- Most pages. Words not in a content file yet are not outlined in the editor.
- `error-text.yaml` beyond `forms` and `upload`, and form rules with a separate
  summary and inline message. Pages for the other forms, so their error
  messages show with them.
- On the drop-out page: how a habitat is named (`names`, `layers`, `stages`),
  and moving a problem to another section.
- Words set in controllers, such as table headings built in JavaScript, and
  shared templates used by several pages with different words.
- More than one link in a block, and bold or other inline styles.
- The tab title is edited in the field list only: it is not on the page, so it
  is not outlined.
- Several people editing at once: each runs their own editor, and their pull
  requests are merged as any others are.
