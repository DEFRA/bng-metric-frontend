import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { recordSampleErrors } from './record-sample-errors.mjs'

const HARNESS_FILES = {
  '_lib.mjs': `
    export const runCapture = async (command, args) => {
      const answers = {
        'origin/main': process.env.MAIN,
        '--abbrev-ref': 'my-branch'
      }
      const found = Object.keys(answers).find((name) => args.includes(name))
      const stdout = found ? answers[found] : 'abc1234'
      return stdout ? { code: 0, stdout: stdout + '\\n' } : { code: 1, stdout }
    }`,
  'example-uploads/expectations.mjs': `
    export const REFUSED = 'refused'
    export const EXAMPLE_FILES_DIR = '/examples'
    export const exampleFiles = () => ['good.gpkg', 'bad.gpkg', 'skipped.gpkg']
    export const isUploaded = (file) => file !== 'skipped.gpkg'
    export const expectationFor = (file) =>
      ({ expected: file === 'bad.gpkg' ? REFUSED : 'accepted' })`,
  'example-uploads/upload-example-file.mjs': `
    export const uploadExampleFile = async (name, file) => ({
      errors: [
        { code: 'A', stage: 'baseline', details: { file }, message: 'x' },
        { code: 'B' }
      ]
    })`,
  'metric-comparison/backend.mjs': `
    export const backendDir = () => process.env.BNG_BACKEND_DIR
    export const isBackendInstalled = () => !process.env.NOT_INSTALLED`
}

describe('#recordSampleErrors', () => {
  let harness
  let samples

  beforeAll(() => {
    harness = mkdtempSync(path.join(tmpdir(), 'harness-'))
    for (const [name, text] of Object.entries(HARNESS_FILES)) {
      const file = path.join(harness, 'scripts', name)
      mkdirSync(path.dirname(file), { recursive: true })
      writeFileSync(file, text)
    }
  })

  afterAll(() => rmSync(harness, { recursive: true }))

  beforeEach(() => {
    samples = path.join(harness, 'samples.json')
    vi.stubEnv('HARNESS_DIR', harness)
    vi.stubEnv('BNG_BACKEND_DIR', harness)
    vi.stubEnv('MAIN', 'abc1234')
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => vi.unstubAllEnvs())

  test('writes what the page reads of each refused file’s errors', async () => {
    await recordSampleErrors(samples)

    const { recordedFrom, files } = JSON.parse(readFileSync(samples, 'utf8'))
    expect(files).toEqual({
      'bad.gpkg': [
        {
          code: 'A',
          stage: 'baseline',
          details: { file: '/examples/bad.gpkg' }
        },
        { code: 'B', details: {} }
      ]
    })
    expect(recordedFrom).toEqual({ backend: 'abc1234', harness: 'abc1234' })
    expect(console.warn).not.toHaveBeenCalled()
  })

  test('says so when the backend is not on main', async () => {
    vi.stubEnv('MAIN', 'def5678')

    await recordSampleErrors(samples)

    expect(vi.mocked(console.warn).mock.calls[0][0]).toContain(
      'is on my-branch (abc1234), not origin/main'
    )
  })

  test('says nothing of main when the backend has none to compare', async () => {
    vi.stubEnv('MAIN', '')

    await recordSampleErrors(samples)

    expect(console.warn).not.toHaveBeenCalled()
  })

  test('says so when there is no harness', async () => {
    vi.stubEnv('HARNESS_DIR', path.join(harness, 'nowhere'))

    await expect(recordSampleErrors(samples)).rejects.toThrow(
      'No bng-metric-harness at'
    )
  })

  test('says so when the backend is not installed', async () => {
    vi.stubEnv('NOT_INSTALLED', 'true')

    await expect(recordSampleErrors(samples)).rejects.toThrow(
      'No installed backend at'
    )
  })
})
