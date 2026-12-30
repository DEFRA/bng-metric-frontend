// How the content editor finds the words of a page it has not laid out
// itself. In place of each field's words the service is given a token that
// names the field. The service's own code and templates put the tokens
// wherever they put the words, and fill in the values the words need. Once
// the page is drawn, each token is replaced with the field's words as the
// content designer has them now.
//
// A token is made of private-use characters no words use, so it passes
// through the service's code, and its HTML and JSON escaping, untouched:
//
//   OPEN page:field MIDDLE name={name} SEPARATOR name={name} CLOSE

import nunjucks from 'nunjucks'

import { splitLink } from '../../src/server/common/error-text/links.js'
import { resolvePage } from '../../src/server/common/page-content/page-content.js'

const OPEN = '\uE000'
const MIDDLE = '\uE001'
const SEPARATOR = '\uE002'
const CLOSE = '\uE003'
const VALUE_OPEN = '\uE004'
const VALUE_CLOSE = '\uE005'

const BRACES = /\{(\w+)\}/g
const VALUE_MARK = new RegExp(String.raw`${VALUE_OPEN}(\w+)${VALUE_CLOSE}`, 'g')

/** Which part of a sentence with a link a token stands for. */
const PARTS = Object.freeze(['before', 'linkText', 'after'])

// A link's words that end in a bracket keep it outside the token: the service
// puts "opens in new tab" inside it.
const CLOSING_BRACKET = ')'
const BRACKETED = 'bracketed'

/** How a page shows a field's words, for the editor to say. */
export const SHOWN = Object.freeze({
  ON_PAGE: 'page',
  HIDDEN: 'hidden',
  IN_TAB: 'tab',
  IN_LIST: 'list',
  IN_CODE: 'code'
})

const escapeHtml = (value) => String(nunjucks.lib.escape(String(value)))

/** The {names} in some words, each once. */
export const namesIn = (words) => [
  ...new Set([...words.matchAll(BRACES)].map(([, name]) => name))
]

/**
 * The token for a field, which the service fills the {names} in as it would
 * in the words themselves.
 *
 * @param {string} id "page:field"
 * @param {string[]} names
 */
export function token(id, names) {
  const values = names.map((name) => `${name}={${name}}`).join(SEPARATOR)
  return `${OPEN}${id}${MIDDLE}${values}${CLOSE}`
}

/**
 * The token for a sentence whose link the service lays out itself: a token
 * for the words before the link, in it and after it, round its real target.
 */
export function linkedToken(id, sentence) {
  const link = splitLink(sentence)
  if (link.target === undefined) {
    return token(id, namesIn(sentence))
  }
  const partToken = (part) =>
    link[part] ? token(`${id}#${part}`, namesIn(link[part])) : ''
  const [before, , after] = PARTS.map(partToken)
  const linkText = link.linkText.endsWith(CLOSING_BRACKET)
    ? token(`${id}#${BRACKETED}`, namesIn(link.linkText)) + CLOSING_BRACKET
    : partToken('linkText')
  return `${before}[${linkText}](${link.target})${after}`
}

/** Split `text` at its outermost tokens: words, then token, then words. */
function splitTokens(text) {
  const found = []
  let depth = 0
  let from = 0
  for (const { 0: mark, index } of text.matchAll(/[\uE000\uE003]/g)) {
    if (mark === OPEN) {
      if (depth === 0) {
        found.push({ text: text.slice(from, index) })
        from = index + 1
      }
      depth += 1
    } else {
      depth -= 1
      if (depth === 0) {
        found.push({ token: text.slice(from, index) })
        from = index + 1
      }
    }
  }
  found.push({ text: text.slice(from) })
  return found
}

/** Some text, with what `words` gives in place of each outermost token. */
const replaceTokens = (text, words) =>
  splitTokens(text)
    .map((piece) =>
      piece.token === undefined ? piece.text : words(piece.token)
    )
    .join('')

/** Split a token's values, leaving those of a token inside a value alone. */
function splitValues(text) {
  const values = {}
  let depth = 0
  let from = 0
  const add = (to) => {
    const pair = text.slice(from, to)
    const equals = pair.indexOf('=')
    if (equals !== -1) {
      values[pair.slice(0, equals)] = pair.slice(equals + 1)
    }
  }
  for (const { 0: mark, index } of text.matchAll(/[\uE000\uE002\uE003]/g)) {
    if (mark !== SEPARATOR) {
      depth += mark === OPEN ? 1 : -1
    } else if (depth === 0) {
      add(index)
      from = index + 1
    } else {
      // It parts the values of a token inside this one.
    }
  }
  add(text.length)
  return values
}

function readToken(source) {
  const middle = source.indexOf(MIDDLE)
  const [id, part] = source.slice(0, middle).split('#')
  return { id, part, values: splitValues(source.slice(middle + 1)) }
}

/** The words of one part of a sentence with a link. */
function partOf(link, part) {
  return part === BRACKETED
    ? link.linkText.slice(0, -CLOSING_BRACKET.length)
    : (link[part] ?? '')
}

/** A field's words with no markup: its text, or its blocks' words. */
function plainWords(entry, part) {
  const words =
    entry.text ?? entry.blocks.flatMap(Object.values).flat().join(' ')
  const link = splitLink(words)
  if (part) {
    return partOf(link, part)
  }
  return link.target === undefined
    ? words
    : `${link.before}${link.linkText}${link.after}`
}

/** A field's words as GOV.UK markup, with a mark for each value. */
function markedUp(entry, part, linkHref) {
  const html = (words) => {
    const marks = Object.fromEntries(
      namesIn(words.text ?? JSON.stringify(words.blocks)).map((name) => [
        name,
        `${VALUE_OPEN}${name}${VALUE_CLOSE}`
      ])
    )
    return `${resolvePage({ fields: { words } }, marks).words}`
  }
  if (entry.blocks) {
    return html(entry)
  }
  const link = splitLink(entry.text)
  if (part) {
    return html({ text: partOf(link, part) })
  }
  if (link.target === undefined) {
    return html(entry)
  }
  const [before, linkText, after] = PARTS.map((name) =>
    html({ text: link[name] })
  )
  return `${before}<a class="govuk-link" href="${escapeHtml(linkHref(link.target))}">${linkText}</a>${after}`
}

// What each place in a page needs of the words put there.
const encoders = {
  text: escapeHtml,
  attribute: escapeHtml,
  json: (words) =>
    JSON.stringify(words)
      .slice(1, -1)
      .replaceAll('<', String.raw`\u003c`),
  jsonAttribute: (words) => escapeHtml(JSON.stringify(words).slice(1, -1))
}

const ATTRIBUTE_VALUE = /="([^"]*)"/g
// Elements whose insides are words or code, never markup.
const RAW_ELEMENT = /^<(script|style|title|option)\b/
const COMMENT_START = '<!--'
const COMMENT_END = '-->'
const VISUALLY_HIDDEN = 'govuk-visually-hidden'

/** The end of some text in a page, or of the page. */
function endOf(html, text, from) {
  const at = html.indexOf(text, from)
  return at === -1 ? html.length : at + text.length
}

/**
 * Split a page into its words, its tags and its comments, in order. A raw
 * element is one piece, with what is inside it.
 *
 * @param {string} html
 * @returns {Generator<{ text?: string, tag?: string, element?: string, inside?: string, close?: string }>}
 */
function* pieces(html) {
  let at = 0
  while (at < html.length) {
    const start = html.indexOf('<', at)
    const next = start === -1 ? html.length : start
    if (next > at) {
      yield { text: html.slice(at, next) }
    }
    if (html.startsWith(COMMENT_START, next)) {
      at = endOf(html, COMMENT_END, next)
      yield { tag: html.slice(next, at) }
    } else if (next < html.length) {
      at = endOf(html, '>', next)
      const tag = html.slice(next, at)
      const [, element] = RAW_ELEMENT.exec(tag) ?? []
      if (element) {
        const close = `</${element}>`
        const from = at
        at = endOf(html, close, from)
        const inside = html.slice(from, at - close.length)
        yield { tag, element, inside, close }
      } else {
        yield { tag }
      }
    } else {
      at = next
    }
  }
}

/** The words put in place of one page's tokens, and which fields they are. */
class PageWords {
  /** How the page shows each field. */
  shown = new Map()

  /** The words it holds that its scripts may show, each with its field. */
  plain = new Map()

  constructor({ entryOf, linkHref, mark }) {
    this.entryOf = entryOf
    this.linkHref = linkHref
    this.mark = mark
  }

  /** A token's field, noted as shown. */
  read(source, how) {
    const { id, part, values } = readToken(source)
    // On the page is how to say it, wherever else it is too.
    if (!this.shown.has(id) || how === SHOWN.ON_PAGE) {
      this.shown.set(id, how)
    }
    const entry = this.entryOf(id)
    const words = plainWords(entry, part)
    this.plain.set(words, id)
    return { id, part, values, entry, words }
  }

  /** Words with no markup, for a place that can hold none. */
  plainly(text, place, how) {
    return replaceTokens(text, (source) => {
      const { values, words } = this.read(source, how)
      return words
        .split(BRACES)
        .map((run, index) =>
          index % 2 === 0
            ? encoders[place](run)
            : this.plainly(values[run] ?? `{${run}}`, place, how)
        )
        .join('')
    })
  }

  /** Words where a page can hold markup, outlined for the editor. */
  onPage(text, how) {
    return replaceTokens(text, (source) => {
      const { id, part, values, entry } = this.read(source, how)
      const words = markedUp(entry, part, this.linkHref).replaceAll(
        VALUE_MARK,
        (_, name) => this.value(name, values, how)
      )
      const tag = entry.blocks ? 'div' : 'span'
      return this.mark
        ? `<${tag} class="ce-field" data-ce="${id}">${words}</${tag}>`
        : words
    })
  }

  value(name, values, how) {
    const value = this.onPage(values[name] ?? `{${name}}`, how)
    return this.mark
      ? `<span class="ce-var" title="Filled in by the page: {${name}}">${value}</span>`
      : value
  }

  inTag(tag) {
    return tag.replaceAll(ATTRIBUTE_VALUE, (whole, value) => {
      if (!value.includes(OPEN)) {
        return whole
      }
      const place = value.startsWith('{') ? 'jsonAttribute' : 'attribute'
      return `="${this.plainly(value, place, SHOWN.HIDDEN)}"`
    })
  }

  /** What is inside an element that can hold no markup. */
  insideRaw(element, inside) {
    if (element === 'script') {
      return this.plainly(inside, 'json', SHOWN.IN_CODE)
    }
    const how = element === 'title' ? SHOWN.IN_TAB : SHOWN.IN_LIST
    return this.plainly(inside, 'text', how)
  }

  draw(html) {
    let hidden = false
    return Array.from(pieces(html), ({ text, tag, element, inside, close }) => {
      if (tag === undefined) {
        return this.onPage(text, hidden ? SHOWN.HIDDEN : SHOWN.ON_PAGE)
      }
      hidden = tag.includes(VISUALLY_HIDDEN)
      return element
        ? this.inTag(tag) + this.insideRaw(element, inside) + close
        : this.inTag(tag)
    }).join('')
  }
}

/**
 * Replace the tokens in a drawn page with their fields' words.
 *
 * @param {string} html
 * @param {object} options
 * @param {(id: string) => { text?: string, blocks?: object[] }} options.entryOf
 *   a field, by "page:field", as it is now
 * @param {(target: string) => string} [options.linkHref] where the link of
 *   words the service gives no link goes
 * @param {boolean} [options.mark] whether to mark each field for the editor
 * @returns {{ html: string, shown: Map<string, string>, plain: Map<string, string> }}
 *   the page, how it shows each field, and the words it holds that the
 *   page's scripts may show, each with its field
 */
export function showWords(
  html,
  { entryOf, linkHref = (target) => target, mark = true }
) {
  const words = new PageWords({ entryOf, linkHref, mark })
  const drawn = words.draw(html)
  return { html: drawn, shown: words.shown, plain: words.plain }
}
