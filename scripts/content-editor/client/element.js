/**
 * Make an element.
 *
 * @param {string} tag
 * @param {Record<string, unknown>} [props] its properties, and its
 *   attributes, for a name with a hyphen
 * @param {...(Node | string | null | undefined | false)} children
 */
export function element(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(props)) {
    if (name.includes('-')) {
      node.setAttribute(name, value)
    } else {
      node[name] = value
    }
  }
  node.append(...children.filter(Boolean))
  return node
}
