import {
  CLIENT_FILE_ERROR_TEXT,
  ERROR_INVALID_FILENAME
} from '../helpers/file-validation-messages.js'
import { all, parseHtml, text } from '../../test-helpers/parse-html.js'
import { renderTemplate } from '../../test-helpers/render-template.js'

const VIEW_MODEL = {
  pageTitle: 'Upload Baseline File',
  heading: 'Upload a GeoPackage (.gpkg) file',
  caption: 'Test Project',
  projectId: 'test-project',
  uploadUrl: '/upload',
  instructionText: 'Choose a GeoPackage file to upload.',
  backHref: '/back',
  cancelHref: '/cancel'
}

function render(viewModel = {}) {
  return parseHtml(
    renderTemplate('upload-geopackage-file.njk', {
      ...VIEW_MODEL,
      ...viewModel
    })
  )
}

describe('upload geopackage file template', () => {
  test('places a backend filename error in the same column as client-side errors', () => {
    const document = render({
      pageTitle: `Error: ${VIEW_MODEL.pageTitle}`,
      error: { text: ERROR_INVALID_FILENAME }
    })

    const column = document
      .querySelector('form')
      .closest('.govuk-grid-column-two-thirds')
    const summary = all(column, ':scope > .govuk-error-summary')

    expect(summary).toHaveLength(1)
    expect(summary[0].textContent).toContain(ERROR_INVALID_FILENAME)
    expect(text(column, '.govuk-form-group .govuk-error-message')).toContain(
      ERROR_INVALID_FILENAME
    )
    expect(summary[0].querySelector('a').getAttribute('href')).toBe('#file')
  })

  test('does not render an error summary when there is no flash error', () => {
    const document = render()

    expect(
      all(
        document.querySelector('form').closest('.govuk-grid-column-two-thirds'),
        ':scope > .govuk-error-summary'
      )
    ).toHaveLength(0)
    expect(all(document, '.govuk-form-group--error')).toHaveLength(0)
  })

  test("hands the browser its checks' messages on the form", () => {
    const document = render({ fileErrorText: CLIENT_FILE_ERROR_TEXT })

    expect(
      JSON.parse(
        document.querySelector('form').getAttribute('data-file-error-text')
      )
    ).toEqual(CLIENT_FILE_ERROR_TEXT)
  })

  test('shows its unavailable text in place of a form with nowhere to post', () => {
    const document = render({
      uploadUrl: undefined,
      uploadUnavailableText: 'Unable to start file upload.'
    })

    expect(all(document, 'form')).toHaveLength(0)
    expect(text(document, '.govuk-body')).toContain(
      'Unable to start file upload.'
    )
  })

  test('keeps the error message, with no link to a missing field, when there is no form', () => {
    const document = render({
      pageTitle: `Error: ${VIEW_MODEL.pageTitle}`,
      uploadUrl: undefined,
      uploadUnavailableText: 'Unable to start file upload.',
      error: { text: 'The file check timed out. Please try again.' }
    })

    const summary = all(document, '.govuk-error-summary')
    expect(summary).toHaveLength(1)
    expect(summary[0].textContent).toContain(
      'The file check timed out. Please try again.'
    )
    expect(all(summary[0], 'a')).toHaveLength(0)
    expect(text(document, '.govuk-body')).toContain(
      'Unable to start file upload.'
    )
  })
})
