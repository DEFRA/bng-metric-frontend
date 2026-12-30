import { Window } from 'happy-dom'

// One window parses every page: the documents it makes are inert, as nothing
// they reference is fetched or run.
const window = new Window({
  settings: {
    disableJavaScriptEvaluation: true,
    disableJavaScriptFileLoading: true,
    disableCSSFileLoading: true
  }
})
const parser = new window.DOMParser()

const INLINE_SCRIPT = /(<script\b[^>]*>)[\s\S]*?(<\/script>)/giu

/**
 * Parse rendered HTML into a happy-dom document, to query as a browser would.
 * Inline scripts are emptied first: happy-dom reads a `<` followed by a letter
 * in one (the layout's `i<p.length`) as a tag, and leaves the rest of the page
 * in `<head>` with an empty `<body>`.
 * @param {string} html
 * @returns {Document}
 */
export function parseHtml(html) {
  return parser.parseFromString(
    html.replaceAll(INLINE_SCRIPT, '$1$2'),
    'text/html'
  )
}

/**
 * Every element under `root` that matches `selector`, as an array.
 * @param {ParentNode} root
 * @param {string} selector
 * @returns {Element[]}
 */
export function all(root, selector) {
  return Array.from(root.querySelectorAll(selector))
}

/**
 * The value a form field submits, as rendered. A select's comes from its
 * `selected` option, or its first when none is: happy-dom's `select.value`
 * picks the wrong option once a parsed select marks any but the first.
 * @param {Element} field
 * @returns {string | undefined}
 */
export function fieldValue(field) {
  if (field.tagName !== 'SELECT') {
    return field.value
  }
  const option =
    field.querySelector('option[selected]') ?? field.querySelector('option')
  return option?.value
}

/**
 * The text of every element under `root` that matches `selector`, joined, or
 * an empty string when none does. Reading every match, not only the first,
 * means a check on text cannot pass by looking at less of the page.
 * @param {ParentNode} root
 * @param {string} selector
 * @returns {string}
 */
export function text(root, selector) {
  return all(root, selector)
    .map((element) => element.textContent)
    .join('')
}
