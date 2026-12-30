// The page being edited, in its frame: finding the words in it that can be
// edited, and showing which ones are being.

const FIELD = '[data-ce]'
const ACTIVE = 'ce-active'

/** Give words the page's own scripts put there the mark of their field. */
function markScriptedWords(page) {
  const list = page.getElementById('ce-words')
  if (!list) {
    return
  }
  const words = new Map(Object.entries(JSON.parse(list.textContent)))
  for (const element of page.body.querySelectorAll('*')) {
    const id =
      element.children.length === 0 && words.get(element.textContent.trim())
    if (id && !element.closest(`${FIELD}, script, option`)) {
      element.dataset.ce = id
      element.classList.add('ce-field')
    }
  }
}

/** Outline a field's words in the page, and scroll to them. */
export function outline(frame, id) {
  const page = frame.contentDocument
  if (!page) {
    return
  }
  for (const element of page.querySelectorAll(`.${ACTIVE}`)) {
    element.classList.remove(ACTIVE)
  }
  const shown = [...page.querySelectorAll(FIELD)].filter(
    ({ dataset }) => dataset.ce === id
  )
  shown.forEach((element) => element.classList.add(ACTIVE))
  shown[0]?.scrollIntoView({ block: 'nearest' })
}

/**
 * Get a page that has just loaded ready to edit.
 *
 * @param {HTMLIFrameElement} frame
 * @param {(id: string) => void} onSelect called with the field selected
 */
export function preparePage(frame, onSelect) {
  const page = frame.contentDocument
  markScriptedWords(page)
  // Nothing in the page works: selecting its words edits them.
  page.addEventListener('submit', (event) => event.preventDefault(), true)
  page.addEventListener(
    'click',
    (event) => {
      // A list opened to look inside it stays usable.
      if (!event.target.closest('summary')) {
        event.preventDefault()
        event.stopPropagation()
      }
      const target = event.target.closest('a, button, label') ?? event.target
      const field = event.target.closest(FIELD) ?? target.querySelector(FIELD)
      if (field) {
        onSelect(field.dataset.ce)
      }
    },
    true
  )
}
