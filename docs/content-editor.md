# Content editor (spike)

A spike to show how a content designer could change the words on the
service's pages without editing templates. It is not finished. It covers four
pages (Home, Manage projects, Name your project, About), the trading summary,
the orange flags, and the form error messages in `error-text.yaml`.

## How it works

- **The words live in one file per page**, in
  `src/server/common/page-content/pages/`. Each file has the page's fields:
  a label for the editor, and either one line of `text` or a list of typed
  `blocks` (paragraph, bulleted list, inset text, warning). There is no
  Markdown, apart from one `[link text](https://…)` link in a block, as in
  `error-text.yaml`.
- **The service reads those files.** A template asks for its page's words
  with `{% set content = pageContent('home') %}` and shows
  `{{ content.heading }}`. A controller reads a tab title with
  `pageText('home', 'pageTitle')`.
- **The editor reads and writes the same files.** It draws each page with
  the service's own templates and GOV.UK styles, so the layout is real, and
  outlines every word that comes from a file. Click a word to edit it; the
  page changes as you type. Save writes the page's file and nothing else.
- **Values the page fills in** are written `{serviceName}`. The file lists the
  ones a field must keep; the editor will not save words that drop one or add
  one the page does not fill in.

## Run it

```bash
npm run build:frontend   # once, for the GOV.UK styles
npm run content-editor   # then open http://localhost:3010
```

It listens on this computer only. It is not part of the deployed service.

After saving, ask Claude to open a pull request with the changed files. The
usual checks run on it: `page-content.test.js` fails if a template uses a
field its file does not have, a file has a field no page shows, or a file
breaks the wording rules.

## Each state of a page

A page often looks different signed in or out, with data or without, or with
an error. `scripts/content-editor/scenarios.mjs` gives each page's states with
made-up data, and the editor has a button for each, above the page, labelled
with the choice it makes (`stateLabel`), such as "Error shown".

## Words that show only sometimes

The code decides what shows; the files hold only the words. Each variant is
a field of its own, and the editor shows where to find it.

- **A page's states.** The trading summary shows Met or Not met tags, or a
  message when trading rules were not calculated. Each is a field, and the
  editor has a state for each (`scenarios.mjs`), drawn from the published
  worked example.
- **Variants picked by a value.** `orange-flags.yaml` has one field per flag
  code. Its `chosenBy` says what picks one. The code reads the file whole
  (`orange-flags.js`), and the editor previews one, several or every flag.
- **Error messages.** A form's error messages are in the `forms` section of
  `error-text.yaml`, but the editor shows them with the page they appear on:
  Name your project shows its own words, then its error messages, and the
  buttons above the page choose "No error" or one of the errors. A scenario's
  `include` (`scenarios.mjs`) says which form field's messages a page shows.
  Saving writes each file that changed, and changes only the edited lines of
  `error-text.yaml`, and only if the file's own checks accept them. The
  messages of forms the editor has no example of yet are under "Other form
  error messages".
- **The drop-out page (File refused).** The `upload` section of
  `error-text.yaml` has words for 75 problems, and a refused file can have any
  mix of them. No words depend on the mix: each problem has its own words,
  and the page groups them under their section headings. So the editor shows
  one problem at a time, chosen from a list grouped by section heading, with
  a search, and a toggle for one habitat or several (`body` or
  `bodySeveral`). Five more states show how the page is laid out: several
  problems, an eligibility problem, a service problem, a problem with no
  words yet, and the page opened with nothing to show. The service's own
  code (`dropoutPage`) lays each one out, from the errors the backend gave for
  one of bng-metric-harness's example GeoPackages, so the preview is what a
  user sees, with the file's own refs and layers. Above the page, the editor
  names the example file.
  - `sample-errors.json` holds the errors, recorded by
    `record-sample-errors.mjs`, which uploads every example file the service
    should refuse through the backend's own code, as the harness's
    `npm run test:uploads` does. Record them again when the backend's errors
    or the example files change:
    `HARNESS_DIR=../bng-metric-harness BNG_BACKEND_DIR=../bng-metric-backend node scripts/content-editor/record-sample-errors.mjs`.
    The backend must be installed and on the commit to show, usually main.
  - For each problem, the editor uses the example file naming the most
    habitats or layers with it. "One" cuts it down to the first. "Several"
    shows it as recorded, or, when the file names only one, the same habitat
    with other refs, or the same error for other layers.
  - "Several problems" is the example file with the most kinds of problem.
  - About half the problems have no example file: service faults, and checks
    no file in the harness fails yet. Those get made-up habitats, and the
    editor says so.
  - The field panel folds each problem's words away, but for those on the
    page as shown and the one being edited.
  - A section heading is repeated on every problem under it in the file. The
    editor shows it once and writes it to each, so editing it cannot split a
    section in two. Moving one problem to another section is not done here.
  - Each entry with interim wording says so.
- **Where each field is shown.** The editor draws every state of every page
  and lists, under each field, the states that show it. A field the current
  state does not show is greyed, with a link to one that does. A field no
  state shows says "No example shows this yet": most form error messages, for
  now, as only the project name form has examples.

## When a page's layout changes, or a new component is added

The developer changes the page and its content file together, in the same
pull request:

| Change                                              | What the developer does                                                                                  |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| New words on a page                                 | Add a field to the page's file, use `content.<field>` in the template                                    |
| Words removed                                       | Remove the field from the file and the template. The test fails on a field no page shows                 |
| New page                                            | Add `pages/<page>.yaml`, call `pageContent('<page>')` in its template, add its states to `scenarios.mjs` |
| New kind of block (for example details, or a table) | Add it to the block schema and `blockHtml` in `page-content.js`, and to the editor's block types         |
| New value filled in by the page                     | Add it to the field's `placeholders` and pass it to `pageContent`                                        |

The content designer does not need to change anything for these: the editor
reads the files, so a new field or page shows up in it.

## Not done in the spike

- Most pages. Words that are not in a file yet are not outlined in the editor.
- `error-text.yaml` beyond `forms` and `upload`, and form rules with a
  separate summary and inline message. Examples for other forms' errors.
- On the drop-out page: how a habitat is named (`names`, `layers`, `stages`).
- Words set in controllers, such as table headings built in JavaScript, and
  shared templates used by several pages with different words.
- More than one link in a block, and bold or other inline styles.
- Words in a page's tab title or a button are previewed, but not outlined in
  the tab title.
