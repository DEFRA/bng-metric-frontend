// A local editor for the words on the service's pages.
//
//   npm run content-editor        then open http://localhost:3010
//   npm run content-editor -- --record
//                                 first record the backend's errors for the
//                                 example GeoPackages (record-sample-errors.mjs)
//
// It shows each page as the service draws it, with every word that comes from
// a content file outlined. A content designer selects some words, sees the
// page change as they type, and saves. Saving writes the words' own file:
// src/server/common/page-content/pages, or error-text.yaml. Nothing else
// changes. Getting the change into the service is a pull request, as for any
// other change. See docs/content-editor.md.
//
// It runs on this computer only, and is not part of the deployed service.

import { fileURLToPath } from 'node:url'

import { createEditor } from './editor.mjs'
import { recordSampleErrors } from './record-sample-errors.mjs'

const DEFAULT_PORT = 3010
// Only this computer can reach the editor.
const HOST = '127.0.0.1'

/**
 * Start the editor.
 *
 * @param {object} [options]
 * @param {boolean} [options.record] record the backend's errors first
 * @param {number} [options.port]
 * @returns {Promise<import('node:http').Server>}
 */
export async function startEditor({
  record = false,
  port = DEFAULT_PORT
} = {}) {
  if (record) {
    try {
      await recordSampleErrors()
    } catch (error) {
      console.error(
        `Could not record the backend's errors, so the editor shows the ones last recorded. ${error.message}`
      )
    }
  }
  console.log('Drawing every page, to find where each of its words is shown…')
  const server = await createEditor()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, HOST, resolve)
  })
  console.log(`Content editor: http://localhost:${server.address().port}`)
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await startEditor({
      record: process.argv.includes('--record'),
      port: Number(process.env.CONTENT_EDITOR_PORT ?? DEFAULT_PORT)
    })
  } catch (error) {
    console.error(
      error.code === 'EADDRINUSE'
        ? 'The content editor is already running, or another program uses its port. Close that one, or set CONTENT_EDITOR_PORT to another number.'
        : error
    )
    process.exit(1)
  }
}
