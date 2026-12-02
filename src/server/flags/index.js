import { createProjectGetPlugin } from '../common/helpers/create-project-get-plugin.js'
import { FLAGS_PATH } from '../common/helpers/unit-type-navigation.js'
import { getController } from './controller.js'

export const flags = createProjectGetPlugin({
  name: 'flags',
  path: FLAGS_PATH,
  getController
})
