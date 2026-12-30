import { JSDOM } from 'jsdom'

// One window parses every page. jsdom runs no scripts and fetches nothing
// unless told to, so the documents it makes are inert.
const parser = new new JSDOM().window.DOMParser()

/**
 * Parse rendered HTML into a jsdom document, to query as a browser would.
 * @param {string} html
 * @returns {Document}
 */
export function parseHtml(html) {
  return parser.parseFromString(html, 'text/html')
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

/**
 * The trimmed text of the first body row's cell under the column headed
 * `heading` in the table under `root`, so a check reads that one cell rather
 * than text that might appear anywhere in the row.
 * @param {ParentNode} root
 * @param {string} heading
 * @returns {string}
 */
export function cellUnder(root, heading) {
  const index = all(root, 'thead th').findIndex(
    (element) => element.textContent.trim() === heading
  )
  if (index < 0) {
    throw new Error(`No column headed "${heading}"`)
  }
  return root.querySelector('tbody tr').children[index].textContent.trim()
}
