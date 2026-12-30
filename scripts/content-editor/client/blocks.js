// The editor for a field made of blocks: paragraphs, bulleted lists and so on.

import { element } from './element.js'

const BLOCK_TYPES = {
  paragraph: 'Paragraph',
  bullets: 'Bulleted list',
  inset: 'Inset text',
  warning: 'Warning'
}
const BULLETS = 'bullets'
const ROWS = 3

const typeOf = (block) => Object.keys(block)[0]
const wordsOf = (block) => [Object.values(block)[0]].flat()

/** Some words, one line each for a list's bullets, as a block. */
function makeBlock(type, lines) {
  return type === BULLETS
    ? { [BULLETS]: lines.filter((line) => line.trim()) }
    : { [type]: lines.join(' ') }
}

const tool = (index, text, name, onclick) =>
  element(
    'button',
    {
      type: 'button',
      className: 'small',
      'aria-label': `${text} block ${index + 1}`,
      'data-control': `${name}-${index}`,
      onclick
    },
    text
  )

class BlocksEditor {
  list = element('div')

  constructor(entry, onChange) {
    this.entry = entry
    this.onChange = onChange
    this.draw()
  }

  /** Draw the blocks again, then put the focus back on a control. */
  change(blocks, focused) {
    this.entry.blocks = blocks
    this.draw()
    const target =
      this.list.querySelector(`[data-control="${focused}"]`) ??
      this.list.querySelector('textarea')
    target.focus()
    this.onChange(this.entry)
  }

  move(index, by) {
    const blocks = [...this.entry.blocks]
    const [moved] = blocks.splice(index, 1)
    blocks.splice(index + by, 0, moved)
    this.change(blocks, `words-${index + by}`)
  }

  setType(index, type) {
    // The words as they are now, not as they were when last drawn.
    const lines = wordsOf(this.entry.blocks[index])
    this.change(
      this.entry.blocks.with(index, makeBlock(type, lines)),
      `type-${index}`
    )
  }

  typeList(type, index) {
    const select = element(
      'select',
      {
        'aria-label': `Type of block ${index + 1}`,
        'data-control': `type-${index}`,
        onchange: () => this.setType(index, select.value)
      },
      ...Object.entries(BLOCK_TYPES).map(([value, name]) =>
        element('option', { value, selected: value === type }, name)
      )
    )
    return select
  }

  tools(type, index) {
    const last = this.entry.blocks.length - 1
    return element(
      'div',
      { className: 'block-tools' },
      this.typeList(type, index),
      index > 0 && tool(index, 'Move up', 'up', () => this.move(index, -1)),
      index < last &&
        tool(index, 'Move down', 'down', () => this.move(index, 1)),
      last > 0 &&
        tool(index, 'Remove', 'remove', () =>
          this.change(this.entry.blocks.toSpliced(index, 1), `words-${index}`)
        )
    )
  }

  words(block, index) {
    const type = typeOf(block)
    const howToList = type === BULLETS ? ', one bullet on each line' : ''
    const area = element('textarea', {
      value: wordsOf(block).join('\n'),
      rows: ROWS,
      'aria-label': `${BLOCK_TYPES[type]}, block ${index + 1}${howToList}`,
      'data-control': `words-${index}`,
      oninput: () => {
        this.entry.blocks = this.entry.blocks.with(
          index,
          makeBlock(type, area.value.split('\n'))
        )
        this.onChange(this.entry)
      }
    })
    return area
  }

  block(block, index) {
    const type = typeOf(block)
    return element(
      'div',
      { className: 'block' },
      this.tools(type, index),
      type === BULLETS &&
        element('p', { className: 'hint' }, 'One bullet on each line'),
      this.words(block, index)
    )
  }

  add() {
    const { blocks } = this.entry
    this.change(
      [...blocks, { paragraph: 'New paragraph' }],
      `words-${blocks.length}`
    )
  }

  draw() {
    this.list.replaceChildren(
      ...this.entry.blocks.map((block, index) => this.block(block, index)),
      element(
        'button',
        { type: 'button', className: 'small', onclick: () => this.add() },
        'Add a block'
      )
    )
  }
}

/**
 * The controls for a field's blocks.
 *
 * @param {{ blocks: object[] }} entry changed as the controls are used
 * @param {(entry: object) => void} onChange
 * @returns {HTMLElement}
 */
export const blocksEditor = (entry, onChange) =>
  new BlocksEditor(entry, onChange).list
