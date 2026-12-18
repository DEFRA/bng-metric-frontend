// SPIKE: record what the backend says about each example GeoPackage it
// refuses, for the content editor's drop-out page (sample-errors.json).
//
//   HARNESS_DIR=../bng-metric-harness BNG_BACKEND_DIR=../bng-metric-backend \
//     node scripts/content-editor/record-sample-errors.mjs
//
// The example files are bng-metric-harness's (example-files/), and the
// harness uploads each through the backend's own code, in process, as its
// `npm run test:uploads` does. The backend must be installed (npm ci) and on
// the commit whose errors the editor should show, usually main.
//
// Run it again when the backend's errors or the example files change. The
// editor works without the file: a problem no example shows gets made-up
// habitats.

import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(import.meta.dirname, '..', '..')
const harness = path.resolve(
  process.env.HARNESS_DIR ?? path.join(root, '..', 'bng-metric-harness')
)
const output = path.join(import.meta.dirname, 'sample-errors.json')

if (!existsSync(path.join(harness, 'scripts', 'example-uploads'))) {
  console.error(
    `No bng-metric-harness at ${harness}. Set HARNESS_DIR to its checkout.`
  )
  process.exit(1)
}

const load = (file) =>
  import(pathToFileURL(path.join(harness, 'scripts', file)).href)
const { EXAMPLE_FILES_DIR, REFUSED, exampleFiles, expectationFor, isUploaded } =
  await load('example-uploads/expectations.mjs')
const { uploadExampleFile } = await load(
  'example-uploads/upload-example-file.mjs'
)
const { backendDir } = await load('metric-comparison/backend.mjs')

const commitOf = (dir) =>
  execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
    cwd: dir,
    encoding: 'utf8'
  }).trim()

/** Only what the drop-out page reads of an error. */
const pageReads = ({ code, stage, details }) => ({
  code,
  ...(stage ? { stage } : {}),
  details: details ?? {}
})

const files = {}
for (const file of exampleFiles().filter(isUploaded)) {
  if (expectationFor(file).expected !== REFUSED) {
    continue
  }
  console.log(`Uploading ${file}`)
  const result = await uploadExampleFile(
    file,
    path.join(EXAMPLE_FILES_DIR, file)
  )
  if (result.errors?.length) {
    files[file] = result.errors.map(pageReads)
  }
}

writeFileSync(
  output,
  `${JSON.stringify(
    {
      recordedFrom: {
        backend: commitOf(backendDir()),
        harness: commitOf(harness)
      },
      files
    },
    null,
    2
  )}\n`
)
console.log(
  `Recorded ${Object.keys(files).length} files' errors in ${path.relative(root, output)}`
)
