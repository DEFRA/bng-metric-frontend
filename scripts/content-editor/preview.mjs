// Drawing the editor's views: each state of each page, as the service draws
// it, with the words as they are now.

import { draftErrorText, draftOf, linkHref } from './contents.mjs'
import { showWords } from './tokens.mjs'

// The service is loaded only once contents.mjs has put its tokens in place.
const { drawPage } = await import('./service.mjs')
const { views } = await import('./views.mjs')

export { views }

// The page that waits for a file to be checked loads itself again.
const REFRESH = /<meta http-equiv="refresh"[^>]*>/g

/** The values of a view's toggle, or one value of nothing. */
const toggleValues = (view) => view.toggle?.values ?? [undefined]

/**
 * One state of a view.
 *
 * @param {string} id - the view
 * @param {string} state
 * @param {string} [toggle]
 * @param {{ mark?: boolean }} [options]
 */
export async function drawState(id, state, toggle, { mark = true } = {}) {
  const view = views[id]
  const example = view.states[state]
  const { html, status } = await drawPage(
    typeof example === 'function'
      ? example(toggle ?? toggleValues(view)[0])
      : example
  )
  return {
    status,
    ...showWords(html.replaceAll(REFRESH, ''), {
      entryOf: draftOf,
      linkHref,
      mark
    })
  }
}

/** Every state of every view, with each value of its toggle. */
export const everyState = () =>
  Object.entries(views).flatMap(([id, view]) =>
    Object.keys(view.states).flatMap((state) =>
      toggleValues(view).map((toggle) => ({ id, state, toggle }))
    )
  )

/**
 * Where each field is shown, found by drawing every state.
 *
 * @returns {Promise<Record<string, Record<string, { how: string, states: Array<[string, string?]> }>>>}
 *   by "page:field", then by view
 */
export async function whereShown() {
  const places = {}
  for (const { id, state, toggle } of everyState()) {
    const { shown } = await drawState(id, state, toggle)
    for (const [field, how] of shown) {
      places[field] ??= {}
      places[field][id] ??= { how, states: [] }
      places[field][id].states.push(toggle ? [state, toggle] : [state])
    }
  }
  return places
}

/** A view's states, as the editor lists them. */
export function statesOf(view) {
  const words = view.describeState ? draftErrorText() : null
  return Object.keys(view.states).map((name) => ({
    name,
    label: name,
    ...view.describeState?.(name, words)
  }))
}
