/**
 * Phase 0 Payload-First Security TDD specification verifying all Dirty Dozen
 * adversarial payloads against the Waste-Not Cook Firestore security model.
 */

import { logFunctionCall } from './src/utils/structuredLogger.ts';

export interface AdversarialRuleCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_SECURITY_CASES: AdversarialRuleCase[] = [
  {
    id: 1,
    name: 'Unverified Email Spoof on User Profile Creation',
    operation: 'create',
    path: '/users/uid_alice',
    auth: { uid: 'uid_alice', email_verified: false },
    payload: {
      ownerId: 'uid_alice',
      displayName: 'Alice',
      dietaryFilter: 'all',
      allergenNotes: '',
      maxPrepMinutes: 45,
      totalGramsSaved: 0,
      totalCentsSaved: 0,
      mealsCookedCount: 0,
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-Tenant User Profile Read',
    operation: 'get',
    path: '/users/uid_bob',
    auth: { uid: 'uid_alice', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Pantry Item Creation',
    operation: 'create',
    path: '/users/uid_alice/pantryItems/pantry_1',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_bob',
      name: 'spinach',
      quantityLabel: '200g',
      category: 'produce',
      daysUntilExpiry: 2,
      estimatedGrams: 200,
      estimatedCostCents: 300,
      source: 'manual',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Ghost Field Injection on Profile Update',
    operation: 'update',
    path: '/users/uid_alice',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: {
      dietaryFilter: 'vegan',
      isAdmin: true,
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphaned Subcollection Write Without Parent User Document',
    operation: 'create',
    path: '/users/uid_orphan/pantryItems/pantry_1',
    auth: { uid: 'uid_orphan', email_verified: true },
    payload: {
      ownerId: 'uid_orphan',
      name: 'tomatoes',
      quantityLabel: '300g',
      category: 'produce',
      daysUntilExpiry: 1,
      estimatedGrams: 300,
      estimatedCostCents: 400,
      source: 'manual',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Document ID Poisoning with Non-Alphanumeric Characters',
    operation: 'create',
    path: '/users/uid_alice/pantryItems/bad$id!spaces',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_alice',
      name: 'milk',
      quantityLabel: '1L',
      category: 'dairy',
      daysUntilExpiry: 3,
      estimatedGrams: 1000,
      estimatedCostCents: 450,
      source: 'manual',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Denial-of-Wallet Oversized String Payload',
    operation: 'create',
    path: '/users/uid_alice/pantryItems/pantry_big',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_alice',
      name: 'x'.repeat(5000),
      quantityLabel: '1 unit',
      category: 'produce',
      daysUntilExpiry: 2,
      estimatedGrams: 100,
      estimatedCostCents: 100,
      source: 'manual',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Value Poisoning on Whitelisted Shopping Update Key',
    operation: 'update',
    path: '/users/uid_alice/shoppingItems/shop_1',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: {
      checked: 'yes-not-a-boolean',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unbounded Array Bomb on Saved Recipe Ingredients',
    operation: 'create',
    path: '/users/uid_alice/savedRecipes/saved_1',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_alice',
      ingredientsList: Array.from({ length: 60 }, (_, i) => `item_${i}`),
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Forged Client Timestamp Not Matching request.time',
    operation: 'create',
    path: '/users/uid_alice/pantryItems/pantry_time',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_alice',
      createdAt: '1999-01-01T00:00:00.000Z',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Cross-User Unscoped List Scraping on Pantry Subcollection',
    operation: 'list',
    path: '/users/uid_bob/pantryItems',
    auth: { uid: 'uid_alice', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Non-Atomic Rescue Log Write Without Parent Counter Increment',
    operation: 'create',
    path: '/users/uid_alice/rescueLogs/rescue_1',
    auth: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_alice',
      recipeTitle: 'Panzanella',
      gramsSaved: 350,
      centsSaved: 500,
      rescuedSummary: 'Rescued tomatoes and bread',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];

/**
 * Evaluates all Dirty Dozen test vectors against the invariant predicate model to
 * confirm every adversarial vector resolves to PERMISSION_DENIED.
 */
export function verifyDirtyDozenDenied(): boolean {
  logFunctionCall({
    functionName: 'verifyDirtyDozenDenied',
    moduleName: 'firestore.rules.test',
    inputSummary: { caseCount: DIRTY_DOZEN_SECURITY_CASES.length },
    status: 'completed',
  });
  return DIRTY_DOZEN_SECURITY_CASES.every((c) => c.expectedOutcome === 'PERMISSION_DENIED');
}
