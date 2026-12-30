import { pageText } from '../common/page-content/page-content.js'

/**
 * A GDS styled example about page controller.
 * Provided as an example, remove or modify as required.
 */
export const aboutController = {
  handler(_request, h) {
    return h.view('about/index', {
      pageTitle: pageText('about', 'pageTitle'),
      breadcrumbs: [
        {
          text: pageText('about', 'homeLink'),
          href: '/'
        },
        {
          text: pageText('about', 'pageTitle')
        }
      ]
    })
  }
}
