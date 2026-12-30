import { STANDARD_TIME_TO_TARGET_SUFFIX } from './constants.js'
import {
  buildCreatedHedgerowViewOnlyViewModel,
  buildEnhancedHedgerowViewOnlyViewModel
} from './enhanced-hedgerow-view-only-view-model.js'

const projectId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
const baselineFeatureId = 'cccccccc-cccc-cccc-cccc-cccccccccccc'

describe('buildEnhancedHedgerowViewOnlyViewModel', () => {
  it('maps an Enhanced hedgerow to the two-section display model', () => {
    const vm = buildEnhancedHedgerowViewOnlyViewModel(
      {
        ref: 'Hedge P-H2',
        sizeMetres: 336,
        units: 4.25,
        retentionCategory: 'Enhanced',
        baseline: { condition: 'Poor' },
        proposed: {
          type: 'Native hedgerow',
          condition: 'Moderate',
          conditionScore: 2,
          distinctiveness: 'Low',
          distinctivenessScore: 2,
          standardTimeToTargetCondition: '10',
          difficulty: 'Low',
          standardDifficulty: 'Low',
          advanceOrDelay: 'Delay',
          finalTimeToTargetCondition: '15',
          difficultyMultiplier: 1
        }
      },
      { projectId, projectName: 'Test Project', baselineFeatureId }
    )

    expect(vm).toMatchObject({
      heading: 'Hedge P-H2',
      pageTitle: 'Hedge P-H2',
      caption: 'Test Project',
      habitatDetailsSectionHeading: 'Post-intervention habitat details',
      timeDifficultySectionHeading: 'Time to target / difficulty',
      habitatUnitsLabel: 'Habitat units delivered',
      interventionDisplay: 'Enhanced',
      sizeDisplay: '0.336km',
      habitatTypeDisplay: 'Native hedgerow',
      distinctivenessDisplay: 'Low (2)',
      conditionDisplay: 'Moderate (2)',
      targetConditionDisplay: 'Moderate (2)',
      standardTimeToTargetDisplay: `Poor to Moderate - 10${STANDARD_TIME_TO_TARGET_SUFFIX}`,
      standardDifficultyDisplay: 'Low',
      advanceOrDelayDisplay: 'Delay',
      finalTimeToTargetDisplay: '15',
      appliedDifficultyMultiplierDisplay: 'Low (×1)',
      habitatUnitsDisplay: '4.25',
      viewBaselineHref: `/baseline-habitat-details?featureId=${baselineFeatureId}&projectId=${projectId}`,
      backHref: `/projects/${projectId}/hedgerows-post-intervention`
    })
  })

  it('uses empty placeholders for a sparse feature', () => {
    const vm = buildEnhancedHedgerowViewOnlyViewModel(
      { retentionCategory: 'Enhanced' },
      { projectId, projectName: 'Test Project', baselineFeatureId: null }
    )

    expect(vm.heading).toBe('')
    expect(vm.sizeDisplay).toBe('')
    expect(vm.targetConditionDisplay).toBe('')
    expect(vm.standardTimeToTargetDisplay).toBe('')
    expect(vm.standardDifficultyDisplay).toBe('')
    expect(vm.advanceOrDelayDisplay).toBe('')
    expect(vm.finalTimeToTargetDisplay).toBe('')
    expect(vm.appliedDifficultyMultiplierDisplay).toBe('')
    expect(vm.viewBaselineHref).toBeNull()
  })
  it('maps Created time to target without a baseline condition or link', () => {
    const vm = buildCreatedHedgerowViewOnlyViewModel(
      {
        ref: 'Hedge P-H3',
        retentionCategory: 'Created',
        proposed: {
          condition: 'Moderate',
          standardTimeToTargetCondition: '10'
        }
      },
      { projectId, projectName: 'Test Project', baselineFeatureId }
    )

    expect(vm.interventionDisplay).toBe('Created')
    expect(vm.standardTimeToTargetDisplay).toBe('Moderate - 10 years')
    expect(vm.viewBaselineHref).toBeNull()
  })

  it('links a Created hedgerow that names a parent to it (BMD-1086)', () => {
    const vm = buildCreatedHedgerowViewOnlyViewModel(
      {
        ref: 'HG018b',
        retentionCategory: 'Created',
        parentFeatureId: baselineFeatureId,
        proposed: {}
      },
      { projectId, projectName: 'Test Project', baselineFeatureId }
    )

    expect(vm.viewBaselineHref).toBe(
      `/baseline-habitat-details?featureId=${baselineFeatureId}&projectId=${projectId}`
    )
  })

  it('uses an empty Created time to target when required values are absent', () => {
    const vm = buildCreatedHedgerowViewOnlyViewModel(
      { retentionCategory: 'Created', proposed: {} },
      { projectId, projectName: 'Test Project' }
    )

    expect(vm.standardTimeToTargetDisplay).toBe('')
  })

  // BMD-1187 covers Retained habitats only.
  it('carries no supporting information', () => {
    const vm = buildEnhancedHedgerowViewOnlyViewModel(
      { ref: 'R1' },
      {
        projectId,
        projectName: 'Test Project',
        baselineFeatureId: null,
        baselineComment: 'A baseline comment'
      }
    )

    expect(vm).not.toHaveProperty('supportingInformationDisplay')
  })
})
