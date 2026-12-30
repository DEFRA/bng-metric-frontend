import { pageTextOf } from '../common/page-content/page-content.js'

const aboutText = pageTextOf('about')

/**
 * A GDS styled example about page controller.
 * Provided as an example, remove or modify as required.
 */
export const aboutController = {
  handler(_request, h) {
    return h.view('about/index', {
      pageTitle: aboutText('pageTitle'),
      breadcrumbs: [
        {
          text: aboutText('homeLink'),
          href: '/'
        },
        {
          text: aboutText('pageTitle')
        }
      ]
    })
  }
}
