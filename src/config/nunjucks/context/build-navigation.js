import { pageText } from '../../../server/common/page-content/page-content.js'

export function buildNavigation(request) {
  return [
    {
      text: pageText('layout', 'projects'),
      href: '/manage-projects',
      current: request?.path?.startsWith('/manage-projects')
    }
  ]
}
