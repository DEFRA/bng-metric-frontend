// Shared by the server render and the browser sortable table. A heading with
// this attribute keeps rows that tie on its column in ascending Ref order,
// whichever way the column is sorted (BMD-1101 AC5/AC6).
export const SORT_TIES_BY_REF_ATTRIBUTE = 'data-sort-ties-by-ref'
// Ref is the first column of a habitat details grid. A table whose Ref is
// elsewhere, such as the Flags page's (BMD-1137), names its index with this
// attribute on the table.
export const REF_COLUMN_INDEX = 0
export const REF_COLUMN_ATTRIBUTE = 'data-ref-column'
