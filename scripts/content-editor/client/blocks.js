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

/**
 * The controls for a field's blocks.
 *
 * @param {{ blocks: object[] }} entry changed as the controls are used
 * @param {(entry: object) => void} onChange
 * @returns {HTMLElement}
 */
export function blocksEditor(entry, onChange) {
  const list = element('div')

  /** Draw the blocks again, then put the focus back on a control. */
  const change = (blocks, focused) => {
    entry.blocks = blocks
    draw()
    const target =
      list.querySelector(`[data-control="${focused}"]`) ??
      list.querySelector('textarea')
    target.focus()
    onChange(entry)
  }

  const move = (index, by) => {
    const blocks = [...entry.blocks]
    const [moved] = blocks.splice(index, 1)
    blocks.splice(index + by, 0, moved)
    change(blocks, `words-${index + by}`)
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

  const typeList = (type, index) => {
    const select = element(
      'select',
      {
        'aria-label': `Type of block ${index + 1}`,
        'data-control': `type-${index}`,
        onchange: () => {
          // The words as they are now, not as they were when last drawn.
          const lines = wordsOf(entry.blocks[index])
          change(
            entry.blocks.with(index, makeBlock(select.value, lines)),
            `type-${index}`
          )
        }
      },
      ...Object.entries(BLOCK_TYPES).map(([value, name]) =>
        element('option', { value, selected: value === type }, name)
      )
    )
    return select
  }

  const drawBlock = (block, index) => {
    const type = typeOf(block)
    const last = entry.blocks.length - 1
    const area = element('textarea', {
      value: wordsOf(block).join('\n'),
      rows: ROWS,
      'aria-label': `${BLOCK_TYPES[type]}, block ${index + 1}${type === BULLETS ? ', one bullet on each line' : ''}`,
      'data-control': `words-${index}`,
      oninput: () => {
        entry.blocks = entry.blocks.with(
          index,
          makeBlock(type, area.value.split('\n'))
        )
        onChange(entry)
      }
    })
    return element(
      'div',
      { className: 'block' },
      element(
        'div',
        { className: 'block-tools' },
        typeList(type, index),
        index > 0 && tool(index, 'Move up', 'up', () => move(index, -1)),
        index < last && tool(index, 'Move down', 'down', () => move(index, 1)),
        last > 0 &&
          tool(index, 'Remove', 'remove', () =>
            change(entry.blocks.toSpliced(index, 1), `words-${index}`)
          )
      ),
      type === BULLETS &&
        element('p', { className: 'hint' }, 'One bullet on each line'),
      area
    )
  }

  const draw = () => {
    list.replaceChildren(
      ...entry.blocks.map(drawBlock),
      element(
        'button',
        {
          type: 'button',
          className: 'small',
          onclick: () =>
            change(
              [...entry.blocks, { paragraph: 'New paragraph' }],
              `words-${entry.blocks.length}`
            )
        },
        'Add a block'
      )
    )
  }

  draw()
  return list
}
