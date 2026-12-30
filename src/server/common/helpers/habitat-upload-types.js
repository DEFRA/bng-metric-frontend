import { pageText } from '../page-content/page-content.js'

const HABITAT_UPLOAD_TYPES = {
  baseline: {
    key: 'baseline',
    projectKey: 'baseline',
    label: 'baseline',
    isPostIntervention: false,
    uploadPageTitle: pageText('upload-geopackage-file', 'baselinePageTitle'),
    uploadInstruction: pageText(
      'upload-geopackage-file',
      'baselineInstruction'
    ),
    uploadRoute: 'upload-baseline-file',
    uploadReceivedRoute: 'upload-received',
    successRoute: 'project-summary',
    detailsRoute: 'baseline-habitat-details',
    backendValidatePath: 'baseline',
    backendFeaturePath: (projectId, featureId) =>
      `projects/${projectId}/features/${featureId}`,
    backendSavePath: (projectId, featureId) =>
      `projects/${projectId}/features/${featureId}`,
    pendingUploadSessionKey: 'pendingUploadId',
    uploadStartedAtSessionKey: 'uploadStartedAt',
    statusFailuresSessionKey: 'uploadStatusFailures',
    uploadErrorSessionKey: 'uploadError',
    validationErrorsSessionKey: 'baselineValidationErrors',
    validationErrorsProjectIdSessionKey: 'baselineValidationErrorsProjectId',
    validationUploadTypeSessionKey: 'validationUploadType'
  },
  postIntervention: {
    key: 'postIntervention',
    projectKey: 'postIntervention',
    label: 'post-intervention',
    isPostIntervention: true,
    uploadPageTitle: pageText(
      'upload-geopackage-file',
      'postInterventionPageTitle'
    ),
    uploadInstruction: pageText(
      'upload-geopackage-file',
      'postInterventionInstruction'
    ),
    uploadRoute: 'upload-post-intervention-file',
    uploadReceivedRoute: 'post-intervention-upload-received',
    successRoute: 'project-summary',
    detailsRoute: 'post-intervention-habitat-details',
    backendValidatePath: 'post-intervention',
    backendFeaturePath: (projectId, featureId) =>
      `projects/${projectId}/post-intervention/features/${featureId}`,
    backendSavePath: (projectId, featureId) =>
      `projects/${projectId}/post-intervention/habitats/${featureId}`,
    pendingUploadSessionKey: 'postInterventionPendingUploadId',
    uploadStartedAtSessionKey: 'postInterventionUploadStartedAt',
    statusFailuresSessionKey: 'postInterventionUploadStatusFailures',
    uploadErrorSessionKey: 'postInterventionUploadError',
    validationErrorsSessionKey: 'postInterventionValidationErrors',
    validationErrorsProjectIdSessionKey:
      'postInterventionValidationErrorsProjectId',
    validationUploadTypeSessionKey: 'validationUploadType'
  }
}

function getHabitatUploadType(key) {
  return HABITAT_UPLOAD_TYPES[key]
}

export { HABITAT_UPLOAD_TYPES, getHabitatUploadType }
