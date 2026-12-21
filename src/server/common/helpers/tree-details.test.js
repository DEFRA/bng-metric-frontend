import { describe, expect, it } from 'vitest'

import {
  treeDetailsFields,
  treeSizeItems,
  treeSizeToSave,
  unsizedTreeDisplays
} from './tree-details.js'

describe('treeDetailsFields', () => {
  it('shows a tree its size class with its area per tree', () => {
    expect(treeDetailsFields('Very large')).toEqual({
      treeSizeDisplay: 'Very large (0.0765)'
    })
  })

  it('shows a size class saved in another case as the list writes it', () => {
    expect(treeDetailsFields(' small ').treeSizeDisplay).toBe('Small (0.0041)')
  })

  it.each([null, undefined, '', '  ', 'N/A'])(
    'shows no data for a size class of %j',
    (treeSize) => {
      expect(treeDetailsFields(treeSize).treeSizeDisplay).toBe('No data')
    }
  )
})

describe('unsizedTreeDisplays', () => {
  it.each([null, undefined, '', '  ', 'N/A'])(
    'shows no data for the size and units of a tree whose size class is %j',
    (treeSize) => {
      expect(unsizedTreeDisplays(treeSize)).toEqual({
        sizeDisplay: 'No data',
        habitatUnitsDisplay: 'No data'
      })
    }
  )

  it('leaves the size and units of a tree with a size class alone', () => {
    expect(unsizedTreeDisplays('Small')).toEqual({})
  })
})

describe('treeSizeItems', () => {
  it('offers a blank choice, then each size class with its area per tree', () => {
    expect(treeSizeItems('Large')).toEqual([
      { value: '', text: 'Choose tree size' },
      { value: 'Small', text: 'Small (0.0041)' },
      { value: 'Medium', text: 'Medium (0.0163)' },
      { value: 'Large', text: 'Large (0.0366)', selected: true },
      { value: 'Very large', text: 'Very large (0.0765)' }
    ])
  })

  it('chooses the saved size class whatever its case or spacing', () => {
    expect(
      treeSizeItems(' very LARGE ').find((item) => item.selected)?.value
    ).toBe('Very large')
  })

  it.each([null, '', 'Huge'])(
    'chooses nothing for a saved size class of %j, leaving the blank choice first',
    (saved) => {
      const items = treeSizeItems(saved)
      expect(items[0]).toEqual({ value: '', text: 'Choose tree size' })
      expect(items.some((item) => item.selected)).toBe(false)
    }
  )
})

describe('treeSizeToSave', () => {
  it('sends a size class the user changed to', () => {
    expect(treeSizeToSave('Large', 'Medium')).toBe('Large')
    expect(treeSizeToSave('Small', null)).toBe('Small')
  })

  it.each([
    ['a listed size class', 'Medium'],
    ['one not in the list, which reads as none', 'N/A']
  ])('sends the blank choice over %s as none, clearing it', (_, saved) => {
    expect(treeSizeToSave('', saved)).toBeNull()
  })

  it('sends a listed size class chosen over one not in the list', () => {
    expect(treeSizeToSave('Small', 'N/A')).toBe('Small')
  })

  it.each([
    ['no dropdown', undefined, 'Medium'],
    ['the saved size class, whatever its case', 'Very large', ' very LARGE '],
    ['the blank choice where none is saved', '', null]
  ])('sends nothing for %s', (_, submitted, saved) => {
    expect(treeSizeToSave(submitted, saved)).toBeUndefined()
  })
})
