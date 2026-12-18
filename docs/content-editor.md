# Content editor (spike)

A spike to show how a content designer could change the words on the
service's pages without editing templates. It is not finished, and covers
four pages: Home, Manage projects, Name your project and About.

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
made-up data, and the editor has a button for each.

## When a page's layout changes, or a new component is added

The developer changes the page and its content file together, in the same
pull request:

| Change | What the developer does |
| --- | --- |
| New words on a page | Add a field to the page's file, use `content.<field>` in the template |
| Words removed | Remove the field from the file and the template. The test fails on a field no page shows |
| New page | Add `pages/<page>.yaml`, call `pageContent('<page>')` in its template, add its states to `scenarios.mjs` |
| New kind of block (for example details, or a table) | Add it to the block schema and `blockHtml` in `page-content.js`, and to the editor's block types |
| New value filled in by the page | Add it to the field's `placeholders` and pass it to `pageContent` |

The content designer does not need to change anything for these: the editor
reads the files, so a new field or page shows up in it.

## Not done in the spike

- Most pages. Words that are not in a file yet are not outlined in the editor.
- `error-text.yaml`. It already holds the error wording in the same style; the
  editor could edit it as another set of fields.
- Words set in controllers, such as table headings built in JavaScript, and
  shared templates used by several pages with different words.
- More than one link in a block, and bold or other inline styles.
- Words in a page's tab title or a button are previewed, but not outlined in
  the tab title.
