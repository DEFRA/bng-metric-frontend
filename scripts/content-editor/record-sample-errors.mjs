// Record what the backend says about each example GeoPackage it
// refuses, for the content editor's drop-out page (sample-errors.json).
//
//   npm run content-editor -- --record     record, then start the editor
//   node scripts/content-editor/record-sample-errors.mjs     record only
//
// The example files are bng-metric-harness's (example-files/), and the
// harness uploads each through the backend's own code, in process, as its
// `npm run test:uploads` does. So it needs the harness and the backend
// checked out beside this repository (or HARNESS_DIR and BNG_BACKEND_DIR
// naming them), the backend installed (npm ci), and the backend on the commit
// whose errors the editor should show, usually main.
//
// Run it when the backend's errors or the example files change. The editor
// works without it, from the file as committed.

import { existsSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { format } from 'prettier'

const root = path.resolve(import.meta.dirname, '..', '..')
export const SAMPLES_FILE = path.join(import.meta.dirname, 'sample-errors.json')

const harnessDir = () =>
  path.resolve(
    process.env.HARNESS_DIR ?? path.join(root, '..', 'bng-metric-harness')
  )

/** Ask git about a checkout, with the harness's own helper. */
const gitWith =
  (runCapture) =>
  async (dir, ...args) => {
    const { code, stdout } = await runCapture('git', args, { cwd: dir })
    return code === 0 ? stdout.trim() : null
  }

/** Only what the drop-out page reads of an error. */
const pageReads = ({ code, stage, details }) => ({
  code,
  ...(stage ? { stage } : {}),
  details: details ?? {}
})

/**
 * Say so when the backend is not on main, as the editor then shows that
 * commit's errors, which a content designer may not expect.
 */
async function warnIfNotMain(git, dir) {
  const head = await git(dir, 'rev-parse', '--short', 'HEAD')
  const main = await git(dir, 'rev-parse', '--short', 'origin/main')
  if (main && head !== main) {
    const branch = await git(dir, 'rev-parse', '--abbrev-ref', 'HEAD')
    console.warn(
      `The backend at ${dir} is on ${branch} (${head}), not origin/main. ` +
        "The editor will show that commit's errors. Check out main, or set BNG_BACKEND_DIR to a checkout of it, and record again."
    )
  }
}

/**
 * Upload every example file the service should refuse, and write the errors
 * the backend gives to sample-errors.json.
 *
 * @param {string} [samplesFile] where to write them
 * @throws {Error} when the harness or the backend cannot be found or run
 */
export async function recordSampleErrors(samplesFile = SAMPLES_FILE) {
  const harness = harnessDir()
  if (!existsSync(path.join(harness, 'scripts', 'example-uploads'))) {
    throw new Error(
      `No bng-metric-harness at ${harness}. Check it out beside this repository, or set HARNESS_DIR to its checkout.`
    )
  }
  const load = (file) =>
    import(pathToFileURL(path.join(harness, 'scripts', file)).href)
  const expectations = await load('example-uploads/expectations.mjs')
  const { uploadExampleFile } = await load(
    'example-uploads/upload-example-file.mjs'
  )
  const { backendDir, isBackendInstalled } = await load(
    'metric-comparison/backend.mjs'
  )
  const backend = backendDir()
  if (!isBackendInstalled(backend)) {
    throw new Error(
      `No installed backend at ${backend}. Run npm ci in it, or set BNG_BACKEND_DIR to an installed checkout.`
    )
  }
  const { runCapture } = await load('_lib.mjs')
  const git = gitWith(runCapture)
  await warnIfNotMain(git, backend)

  const refused = expectations
    .exampleFiles()
    .filter(expectations.isUploaded)
    .filter(
      (file) =>
        expectations.expectationFor(file).expected === expectations.REFUSED
    )
  console.log(
    `Recording the backend's errors for ${refused.length} example files…`
  )
  const files = {}
  for (const file of refused) {
    const result = await uploadExampleFile(
      file,
      path.join(expectations.EXAMPLE_FILES_DIR, file)
    )
    if (result.errors?.length) {
      files[file] = result.errors.map(pageReads)
    }
  }

  const recordedFrom = {
    backend: await git(backend, 'rev-parse', '--short', 'HEAD'),
    harness: await git(harness, 'rev-parse', '--short', 'HEAD')
  }
  writeFileSync(
    samplesFile,
    await format(JSON.stringify({ recordedFrom, files }), { parser: 'json' })
  )
  console.log(
    `Recorded ${Object.keys(files).length} files' errors from backend ${recordedFrom.backend} in ${path.relative(root, samplesFile)}`
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await recordSampleErrors()
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
