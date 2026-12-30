import { LOW_AT_ANY_ADVANCE } from './created-area-test-fixtures.js'

const NATIVE_HEDGEROW = 'Native hedgerow'

export const hedgerowCreationReference = {
  featureType: 'hedgerow',
  hasBroadHabitat: false,
  habitatTypes: [
    {
      name: NATIVE_HEDGEROW,
      distinctiveness: 'Low',
      distinctivenessScore: 2,
      difficulty: 'Low',
      difficultyMultiplier: 1,
      conditions: [
        {
          condition: 'Good',
          score: 3,
          years: 7,
          difficultySteps: LOW_AT_ANY_ADVANCE
        },
        {
          condition: 'Poor',
          score: 1,
          years: 1,
          difficultySteps: LOW_AT_ANY_ADVANCE
        }
      ]
    },
    {
      name: 'Native hedgerow with trees',
      distinctiveness: 'Medium',
      distinctivenessScore: 4,
      difficulty: 'Low',
      difficultyMultiplier: 1,
      conditions: [
        {
          condition: 'Good',
          score: 3,
          years: 10,
          difficultySteps: LOW_AT_ANY_ADVANCE
        }
      ]
    }
  ],
  strategicSignificance: [
    { value: 'Low', score: 1 },
    { value: 'High', score: 1.15 }
  ],
  timeMultipliers: {
    0: 1,
    1: 0.965,
    5: 0.8368287006,
    7: 0.7792758067,
    10: 0.7,
    '30+': 0.3197967361
  }
}
export const createdHedgerowFeature = {
  featureId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  ref: 'H-1',
  retentionCategory: 'Created',
  sizeMetres: 336,
  units: 1.57,
  proposed: {
    type: NATIVE_HEDGEROW,
    condition: 'Good',
    strategicSignificanceCategory: 'Low',
    advanceYears: 0,
    delayYears: 0
  }
}

// BMD-1046: /reference/hedgerow-enhancement for a Native hedgerow baseline in
// Moderate condition, cut down to two habitat types. Moderate is the
// baseline's own condition, so Native hedgerow is offered Good only; a move to
// the more distinctive Species-rich native hedgerow takes G-6's type-to-type
// time, whatever the target condition.
export const hedgerowEnhancementReference = {
  featureType: 'hedgerow',
  hasBroadHabitat: false,
  habitatTypes: [
    {
      name: NATIVE_HEDGEROW,
      distinctiveness: 'Low',
      distinctivenessScore: 2,
      difficulty: 'Low',
      difficultyMultiplier: 1,
      conditions: [
        {
          condition: 'Good',
          score: 3,
          years: 2,
          difficultySteps: LOW_AT_ANY_ADVANCE
        }
      ]
    },
    {
      name: 'Species-rich native hedgerow',
      distinctiveness: 'Medium',
      distinctivenessScore: 4,
      difficulty: 'Low',
      difficultyMultiplier: 1,
      conditions: [
        {
          condition: 'Good',
          score: 3,
          years: 5,
          difficultySteps: LOW_AT_ANY_ADVANCE
        },
        {
          condition: 'Moderate',
          score: 2,
          years: 5,
          difficultySteps: LOW_AT_ANY_ADVANCE
        }
      ]
    }
  ],
  strategicSignificance: hedgerowCreationReference.strategicSignificance,
  timeMultipliers: {
    ...hedgerowCreationReference.timeMultipliers,
    2: 0.931225
  }
}

export const enhancedHedgerowFeature = {
  featureId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  ref: 'HG-E',
  retentionCategory: 'Enhanced',
  // The baseline feature it enhances (controller-test-helpers' baselineFeatureId).
  parentFeatureId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
  sizeMetres: 336,
  units: 2.5,
  status: 'Complete',
  baseline: { type: NATIVE_HEDGEROW, condition: 'Moderate' },
  proposed: {
    type: NATIVE_HEDGEROW,
    condition: 'Good',
    strategicSignificanceCategory: 'Low',
    strategicSignificance: 'Low',
    advanceYears: 0,
    delayYears: 0
  }
}
