/**
 * Persistent Firestore repository for user kitchen settings, pantry inventory,
 * bookmarked recipes, 1-tap shopping list items, and atomic meal-rescue logs.
 * Strictly enforces firebase-blueprint.json validation bounds before every write.
 */

import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { APP_CONFIG, DIETARY_FILTERS, PANTRY_CATEGORIES } from '../config/appConfig';
import type {
  DietaryFilter,
  GeneratedRecipe,
  PantryCategory,
  PantryItemRecord,
  PantrySource,
  RescueLogRecord,
  SavedRecipeRecord,
  ShoppingItemRecord,
  UserKitchenSettings,
} from '../types/kitchen';
import { logFunctionCall } from '../utils/structuredLogger';
import { OperationType, db, handleFirestoreError } from './firebaseClient';

const LIMITS = APP_CONFIG.VALIDATION_LIMITS;

/**
 * Generates a Firestore-safe alphanumeric document identifier matching
 * the blueprint pattern ^[a-zA-Z0-9_\-]+$.
 */
export function createSafeDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'doc';
  const rand = Math.random().toString(36).slice(2, 10);
  const id = `${cleanPrefix}_${Date.now()}_${rand}`.slice(0, LIMITS.ID_MAX_LEN);
  logFunctionCall({
    functionName: 'createSafeDocId',
    moduleName: 'firestoreKitchenService',
    inputSummary: { prefix },
    outputSummary: { id },
    status: 'completed',
  });
  return id;
}

/**
 * Clamps and trims a string to a maximum character boundary with a fallback value.
 */
function clampString(value: string | undefined, maxLen: number, fallback = ''): string {
  const trimmed = (value ?? '').trim();
  const effective = trimmed.length > 0 ? trimmed : fallback;
  return effective.slice(0, maxLen);
}

/**
 * Ensures the root /users/{uid} kitchen profile exists without storing PII like email.
 */
export async function ensureUserKitchenProfile(user: User): Promise<UserKitchenSettings> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  logFunctionCall({
    functionName: 'ensureUserKitchenProfile',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid },
    status: 'started',
  });

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        ownerId: uid,
        displayName: String(data.displayName || 'Home Chef'),
        dietaryFilter: (data.dietaryFilter as DietaryFilter) || 'all',
        allergenNotes: String(data.allergenNotes || ''),
        maxPrepMinutes: Number(data.maxPrepMinutes || APP_CONFIG.THRESHOLDS.DEFAULT_MAX_PREP_MINUTES),
        totalGramsSaved: Number(data.totalGramsSaved || 0),
        totalCentsSaved: Number(data.totalCentsSaved || 0),
        mealsCookedCount: Number(data.mealsCookedCount || 0),
      };
    }

    const initialProfile: UserKitchenSettings = {
      ownerId: uid,
      displayName: clampString(user.displayName || 'Home Chef', LIMITS.DISPLAY_NAME_MAX_LEN, 'Home Chef'),
      dietaryFilter: 'all',
      allergenNotes: '',
      maxPrepMinutes: APP_CONFIG.THRESHOLDS.DEFAULT_MAX_PREP_MINUTES,
      totalGramsSaved: 0,
      totalCentsSaved: 0,
      mealsCookedCount: 0,
    };

    await setDoc(userRef, {
      ...initialProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return initialProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

/**
 * Loads all user-scoped pantry items, saved recipes, shopping items, and rescue logs
 * using bounded queries gated on ownerId.
 */
export async function loadAllUserKitchenCollections(uid: string): Promise<{
  pantry: PantryItemRecord[];
  savedRecipes: SavedRecipeRecord[];
  shoppingList: ShoppingItemRecord[];
  rescueLogs: RescueLogRecord[];
}> {
  logFunctionCall({
    functionName: 'loadAllUserKitchenCollections',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid },
    status: 'started',
  });

  const pantryPath = `users/${uid}/pantryItems`;
  const recipesPath = `users/${uid}/savedRecipes`;
  const shoppingPath = `users/${uid}/shoppingItems`;
  const logsPath = `users/${uid}/rescueLogs`;

  let pantry: PantryItemRecord[] = [];
  try {
    const q = query(
      collection(db, pantryPath),
      where('ownerId', '==', uid),
      limit(APP_CONFIG.THRESHOLDS.MAX_PANTRY_QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    pantry = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PantryItemRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pantryPath);
  }

  let savedRecipes: SavedRecipeRecord[] = [];
  try {
    const q = query(
      collection(db, recipesPath),
      where('ownerId', '==', uid),
      limit(APP_CONFIG.THRESHOLDS.MAX_RECIPES_QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    savedRecipes = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SavedRecipeRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, recipesPath);
  }

  let shoppingList: ShoppingItemRecord[] = [];
  try {
    const q = query(
      collection(db, shoppingPath),
      where('ownerId', '==', uid),
      limit(APP_CONFIG.THRESHOLDS.MAX_SHOPPING_QUERY_LIMIT)
    );
    const snap = await getDocs(q);
    shoppingList = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ShoppingItemRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, shoppingPath);
  }

  let rescueLogs: RescueLogRecord[] = [];
  try {
    const q = query(
      collection(db, logsPath),
      where('ownerId', '==', uid),
      limit(APP_CONFIG.THRESHOLDS.MAX_RESCUE_LOGS_LIMIT)
    );
    const snap = await getDocs(q);
    rescueLogs = snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined;
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        recipeTitle: String(data.recipeTitle || ''),
        gramsSaved: Number(data.gramsSaved || 0),
        centsSaved: Number(data.centsSaved || 0),
        rescuedSummary: String(data.rescuedSummary || ''),
        cookedAtIso: ts,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, logsPath);
  }

  return { pantry, savedRecipes, shoppingList, rescueLogs };
}

/**
 * Persists updated dietary filter, allergen exclusions, and max prep time to Firestore.
 */
export async function updateUserKitchenFiltersInFirestore(
  uid: string,
  filters: {
    dietaryFilter: DietaryFilter;
    allergenNotes: string;
    maxPrepMinutes: number;
  }
): Promise<void> {
  const path = `users/${uid}`;
  logFunctionCall({
    functionName: 'updateUserKitchenFiltersInFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, ...filters },
    status: 'started',
  });

  const validDiet: DietaryFilter = (DIETARY_FILTERS as readonly string[]).includes(
    filters.dietaryFilter
  )
    ? filters.dietaryFilter
    : 'all';

  try {
    await updateDoc(doc(db, 'users', uid), {
      dietaryFilter: validDiet,
      allergenNotes: (filters.allergenNotes || '').trim().slice(0, LIMITS.ALLERGEN_NOTES_MAX_LEN),
      maxPrepMinutes: Math.max(
        APP_CONFIG.THRESHOLDS.MIN_PREP_MINUTES,
        Math.min(APP_CONFIG.THRESHOLDS.MAX_PREP_MINUTES, Math.round(filters.maxPrepMinutes))
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Adds a validated pantry ingredient document to /users/{uid}/pantryItems/{itemId}.
 */
export async function addPantryItemToFirestore(
  uid: string,
  input: {
    name: string;
    quantityLabel: string;
    category: PantryCategory;
    daysUntilExpiry: number;
    estimatedGrams: number;
    estimatedCostCents: number;
    source: PantrySource;
  }
): Promise<PantryItemRecord> {
  const itemId = createSafeDocId('pantry');
  const path = `users/${uid}/pantryItems/${itemId}`;
  const validCategory: PantryCategory = (PANTRY_CATEGORIES as readonly string[]).includes(
    input.category
  )
    ? input.category
    : 'other';
  const validSource: PantrySource = ['manual', 'camera', 'receipt'].includes(input.source)
    ? input.source
    : 'manual';

  const record: PantryItemRecord = {
    id: itemId,
    ownerId: uid,
    name: clampString(input.name, LIMITS.ITEM_NAME_MAX_LEN, 'Ingredient'),
    quantityLabel: clampString(input.quantityLabel, LIMITS.QUANTITY_LABEL_MAX_LEN, '1 unit'),
    category: validCategory,
    daysUntilExpiry: Math.max(-30, Math.min(365, Math.round(input.daysUntilExpiry))),
    estimatedGrams: Math.max(1, Math.min(25000, Math.round(input.estimatedGrams || 200))),
    estimatedCostCents: Math.max(0, Math.min(100000, Math.round(input.estimatedCostCents || 250))),
    source: validSource,
  };

  logFunctionCall({
    functionName: 'addPantryItemToFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, name: record.name, source: record.source },
    status: 'started',
  });

  try {
    const { id: _unused, ...docPayload } = record;
    await setDoc(doc(db, 'users', uid, 'pantryItems', itemId), {
      ...docPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Updates spoilage countdown and quantity label for an existing pantry item.
 */
export async function updatePantryItemInFirestore(
  uid: string,
  itemId: string,
  daysUntilExpiry: number,
  quantityLabel: string
): Promise<void> {
  const path = `users/${uid}/pantryItems/${itemId}`;
  logFunctionCall({
    functionName: 'updatePantryItemInFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, itemId, daysUntilExpiry },
    status: 'started',
  });

  try {
    await updateDoc(doc(db, 'users', uid, 'pantryItems', itemId), {
      daysUntilExpiry: Math.max(-30, Math.min(365, Math.round(daysUntilExpiry))),
      quantityLabel: clampString(quantityLabel, LIMITS.QUANTITY_LABEL_MAX_LEN, '1 unit'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Deletes a pantry ingredient from /users/{uid}/pantryItems/{itemId}.
 */
export async function deletePantryItemFromFirestore(uid: string, itemId: string): Promise<void> {
  const path = `users/${uid}/pantryItems/${itemId}`;
  logFunctionCall({
    functionName: 'deletePantryItemFromFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, itemId },
    status: 'started',
  });
  try {
    await deleteDoc(doc(db, 'users', uid, 'pantryItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Bookmarks an AI-generated recipe into /users/{uid}/savedRecipes/{recipeId} with
 * strictly bounded arrays matching firebase-blueprint.json.
 */
export async function saveRecipeToFirestore(
  uid: string,
  recipe: GeneratedRecipe
): Promise<SavedRecipeRecord> {
  const recipeId = createSafeDocId('saved');
  const path = `users/${uid}/savedRecipes/${recipeId}`;

  const ingredientsList = (recipe.ingredients || [])
    .slice(0, LIMITS.MAX_INGREDIENTS_ARRAY)
    .map((ing) => clampString(`${ing.amount} ${ing.name}`, LIMITS.MAX_INGREDIENT_LINE_LEN, '1 item'));
  if (ingredientsList.length === 0) {
    ingredientsList.push('Pantry ingredients');
  }

  const boundedSteps = (recipe.steps || []).slice(0, LIMITS.MAX_STEPS_ARRAY);
  const stepsList = boundedSteps.map((s) =>
    clampString(s.instruction, LIMITS.MAX_STEP_LINE_LEN, 'Cook until tender.')
  );
  const stepTimersSeconds = boundedSteps.map((s) =>
    Math.max(0, Math.min(7200, Math.round(s.timerSeconds || 0)))
  );
  if (stepsList.length === 0) {
    stepsList.push('Combine ingredients and cook until done.');
    stepTimersSeconds.push(0);
  }

  const record: SavedRecipeRecord = {
    id: recipeId,
    ownerId: uid,
    title: clampString(recipe.title, LIMITS.RECIPE_TITLE_MAX_LEN, 'Zero-Waste Dish'),
    summary: clampString(recipe.summary, LIMITS.RECIPE_SUMMARY_MAX_LEN, 'Rescued pantry meal.'),
    readyInMinutes: Math.max(1, Math.min(300, Math.round(recipe.readyInMinutes || 25))),
    servings: Math.max(1, Math.min(20, Math.round(recipe.servings || 2))),
    caloriesPerServing: Math.max(0, Math.min(5000, Math.round(recipe.macros?.calories || 420))),
    proteinGrams: Math.max(0, Math.min(500, Math.round(recipe.macros?.proteinGrams || 20))),
    carbsGrams: Math.max(0, Math.min(500, Math.round(recipe.macros?.carbsGrams || 40))),
    fatGrams: Math.max(0, Math.min(500, Math.round(recipe.macros?.fatGrams || 14))),
    rescuedCount: Math.max(0, Math.min(30, (recipe.rescuedIngredients || []).length)),
    estimatedGramsSaved: Math.max(0, Math.min(25000, Math.round(recipe.estimatedGramsSaved || 300))),
    estimatedCentsSaved: Math.max(0, Math.min(100000, Math.round(recipe.estimatedCentsSaved || 450))),
    zeroWasteTip: clampString(
      recipe.zeroWasteChefTip,
      LIMITS.ZERO_WASTE_TIP_MAX_LEN,
      'Simmer leftover trimmings into vegetable stock.'
    ),
    ingredientsList,
    stepsList,
    stepTimersSeconds,
  };

  logFunctionCall({
    functionName: 'saveRecipeToFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, title: record.title },
    status: 'started',
  });

  try {
    const { id: _unused, ...docPayload } = record;
    await setDoc(doc(db, 'users', uid, 'savedRecipes', recipeId), {
      ...docPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Removes a bookmarked recipe from /users/{uid}/savedRecipes/{recipeId}.
 */
export async function deleteSavedRecipeFromFirestore(
  uid: string,
  recipeId: string
): Promise<void> {
  const path = `users/${uid}/savedRecipes/${recipeId}`;
  logFunctionCall({
    functionName: 'deleteSavedRecipeFromFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, recipeId },
    status: 'started',
  });
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedRecipes', recipeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Adds a missed ingredient to the persistent 1-tap shopping list.
 */
export async function addShoppingItemToFirestore(
  uid: string,
  input: {
    name: string;
    recipeTitle: string;
    substituteHint: string;
  }
): Promise<ShoppingItemRecord> {
  const shopId = createSafeDocId('shop');
  const path = `users/${uid}/shoppingItems/${shopId}`;

  const record: ShoppingItemRecord = {
    id: shopId,
    ownerId: uid,
    name: clampString(input.name, LIMITS.SHOPPING_NAME_MAX_LEN, 'Grocery item'),
    recipeTitle: (input.recipeTitle || '').trim().slice(0, LIMITS.RECIPE_TITLE_MAX_LEN),
    checked: false,
    substituteHint: (input.substituteHint || '').trim().slice(0, LIMITS.SUBSTITUTE_HINT_MAX_LEN),
  };

  logFunctionCall({
    functionName: 'addShoppingItemToFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, name: record.name },
    status: 'started',
  });

  try {
    const { id: _unused, ...docPayload } = record;
    await setDoc(doc(db, 'users', uid, 'shoppingItems', shopId), {
      ...docPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Toggles checked state on a shopping list entry.
 */
export async function toggleShoppingItemInFirestore(
  uid: string,
  shopId: string,
  checked: boolean
): Promise<void> {
  const path = `users/${uid}/shoppingItems/${shopId}`;
  logFunctionCall({
    functionName: 'toggleShoppingItemInFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, shopId, checked },
    status: 'started',
  });
  try {
    await updateDoc(doc(db, 'users', uid, 'shoppingItems', shopId), {
      checked: Boolean(checked),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Deletes an item from the persistent shopping list.
 */
export async function deleteShoppingItemFromFirestore(uid: string, shopId: string): Promise<void> {
  const path = `users/${uid}/shoppingItems/${shopId}`;
  logFunctionCall({
    functionName: 'deleteShoppingItemFromFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, shopId },
    status: 'started',
  });
  try {
    await deleteDoc(doc(db, 'users', uid, 'shoppingItems', shopId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Atomically logs a completed zero-waste meal rescue and increments the user's
 * cumulative food-grams and money-saved counters in a single writeBatch.
 */
export async function recordCookedMealRescueInFirestore(
  uid: string,
  payload: {
    recipeTitle: string;
    gramsSaved: number;
    centsSaved: number;
    rescuedSummary: string;
  }
): Promise<RescueLogRecord> {
  const logId = createSafeDocId('rescue');
  const logPath = `users/${uid}/rescueLogs/${logId}`;
  const cleanGrams = Math.max(1, Math.min(25000, Math.round(payload.gramsSaved || 250)));
  const cleanCents = Math.max(0, Math.min(100000, Math.round(payload.centsSaved || 350)));
  const cleanTitle = clampString(payload.recipeTitle, LIMITS.RECIPE_TITLE_MAX_LEN, 'Rescued Meal');
  const cleanSummary = clampString(
    payload.rescuedSummary,
    LIMITS.RESCUE_SUMMARY_MAX_LEN,
    'Pantry rescue meal cooked'
  );

  logFunctionCall({
    functionName: 'recordCookedMealRescueInFirestore',
    moduleName: 'firestoreKitchenService',
    inputSummary: { uid, recipeTitle: cleanTitle, gramsSaved: cleanGrams, centsSaved: cleanCents },
    status: 'started',
  });

  try {
    const batch = writeBatch(db);
    const logRef = doc(db, 'users', uid, 'rescueLogs', logId);
    const userRef = doc(db, 'users', uid);

    batch.set(logRef, {
      ownerId: uid,
      recipeTitle: cleanTitle,
      gramsSaved: cleanGrams,
      centsSaved: cleanCents,
      rescuedSummary: cleanSummary,
      createdAt: serverTimestamp(),
    });

    batch.update(userRef, {
      totalGramsSaved: increment(cleanGrams),
      totalCentsSaved: increment(cleanCents),
      mealsCookedCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      id: logId,
      ownerId: uid,
      recipeTitle: cleanTitle,
      gramsSaved: cleanGrams,
      centsSaved: cleanCents,
      rescuedSummary: cleanSummary,
      cookedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, logPath);
  }
}
