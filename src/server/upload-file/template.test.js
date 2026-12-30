import { all, parseHtml, text } from '../test-helpers/parse-html.js'
import { renderTemplate } from '../test-helpers/render-template.js'
import { FILE_TYPES, SELECT_FILE_TYPE_ERROR } from './controller.js'

const PROJECT_ID = '11111111-1111-4111-8111-111111111111'

function render(error, selected) {
  return parseHtml(
    renderTemplate('upload-file/index.njk', {
      pageTitle: error
        ? 'Error: What would you like to upload?'
        : 'What would you like to upload?',
      heading: 'What would you like to upload?',
      caption: 'Habitat project',
      projectId: PROJECT_ID,
      returnUrl: `/projects/${PROJECT_ID}/project-summary`,
      backHref: `/projects/${PROJECT_ID}/project-summary`,
      cancelHref: `/projects/${PROJECT_ID}/project-summary`,
      crumb: 'csrf-token',
      items: Object.values(FILE_TYPES).map(({ value, text }) => ({
        value,
        text,
        checked: value === selected
      })),
      error
    })
  )
}

describe('upload file template', () => {
  test('renders the required page content and controls', () => {
    const document = render()

    expect(text(document, 'h1')).toContain('What would you like to upload?')
    expect(text(document, '.govuk-caption-m')).toContain('Habitat project')
    expect(text(document, 'main')).toContain(
      'You can either use a baseline file to check the details of your project, or a post-intervention file to review its BNG status.'
    )
    expect(text(document, 'main')).toContain(
      'Choose from the following options:'
    )
    expect(all(document, 'input[name="uploadType"]')).toHaveLength(2)
    expect(text(document, 'label[for="uploadType"]')).toContain(
      FILE_TYPES.baseline.text
    )
    expect(text(document, 'label[for="uploadType-2"]')).toContain(
      FILE_TYPES.postIntervention.text
    )
    expect(text(document, 'button')).toContain('Continue')
    expect(
      document.querySelector('a.govuk-back-link').getAttribute('href')
    ).toBe(`/projects/${PROJECT_ID}/project-summary`)
    expect(all(document, 'a.govuk-link').at(-1).textContent).toContain('Cancel')
    expect(
      document.querySelector('input[name="crumb"]').getAttribute('value')
    ).toBe('csrf-token')
  })

  test('renders the error summary and inline error', () => {
    const document = render(
      SELECT_FILE_TYPE_ERROR,
      FILE_TYPES.postIntervention.value
    )

    expect(text(document, '.govuk-error-summary__title')).toContain(
      'There is a problem'
    )
    expect(text(document, '.govuk-error-summary__list')).toContain(
      SELECT_FILE_TYPE_ERROR
    )
    expect(text(document, '.govuk-error-message')).toContain(
      SELECT_FILE_TYPE_ERROR
    )
    expect(document.querySelector('#uploadType-2').matches(':checked')).toBe(
      true
    )
  })
})
