import { SortableTable } from '@ministryofjustice/frontend'

import {
  REF_COLUMN_ATTRIBUTE,
  REF_COLUMN_INDEX,
  SORT_TIES_BY_REF_ATTRIBUTE
} from '../../shared/habitat-details-sort.js'

function refColumnIndex($table) {
  const index = Number.parseInt($table?.getAttribute(REF_COLUMN_ATTRIBUTE), 10)
  return Number.isInteger(index) && index >= 0 ? index : REF_COLUMN_INDEX
}

function compareValues(left, right) {
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right
  }
  return left.toString().localeCompare(right.toString())
}

/**
 * MoJ's sortable table, except that a column whose heading carries
 * SORT_TIES_BY_REF_ATTRIBUTE keeps tied rows in ascending Ref order in both
 * directions. Ref is the column the table's REF_COLUMN_ATTRIBUTE names, or
 * the first column when it names none. MoJ alone reverses its comparison for a descending sort, so a
 * tie would keep whatever order the last sort left it in.
 */
export class HabitatDetailsSortableTable extends SortableTable {
  // MoJ resets aria-sort on every heading after a sort, so a column left
  // unsortable (no aria-sort, so no button) would be announced as sortable.
  // Only headings with a sort button are reset.
  removeButtonStates() {
    for (const $heading of this.$headings) {
      if ($heading.querySelector('button')) {
        $heading.setAttribute('aria-sort', 'none')
      }
    }
  }

  sort($rows, columnNumber, sortDirection) {
    const $heading = this.$headings[columnNumber]
    if (!$heading?.hasAttribute(SORT_TIES_BY_REF_ATTRIBUTE)) {
      return super.sort($rows, columnNumber, sortDirection)
    }

    const valueAt = ($row, index) => {
      const $cell = $row.querySelectorAll('td, th')[index]
      return $cell ? this.getCellValue($cell) : ''
    }
    const direction = sortDirection === 'ascending' ? 1 : -1
    const refColumn = refColumnIndex(this.$root)

    return $rows.sort(
      ($rowA, $rowB) =>
        direction *
          compareValues(
            valueAt($rowA, columnNumber),
            valueAt($rowB, columnNumber)
          ) ||
        compareValues(valueAt($rowA, refColumn), valueAt($rowB, refColumn))
    )
  }
}
