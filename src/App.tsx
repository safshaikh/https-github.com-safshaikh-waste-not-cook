/**
 * Root Waste-Not Cook application orchestrating Firebase Auth state, persistent
 * Firestore kitchen synchronization, local session state when signed out, debounced
 * filter persistence, Gemini recipe generation, camera scanning, and Hands-Free Cooking Mode.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FridgeReceiptScannerModal } from './components/FridgeReceiptScannerModal';
import { HandsFreeCookingModal } from './components/HandsFreeCookingModal';
import { KitchenHeroAndFilters } from './components/KitchenHeroAndFilters';
import { PantryInventorySection } from './components/PantryInventorySection';
import { RecipeResultsGrid } from './components/RecipeResultsGrid';
import {
  SavedRecipesSection,
  ShoppingListSection,
} from './components/ShoppingAndSavedSection';
import { TopNavHeader, type WorkspaceSection } from './components/TopNavHeader';
import { WasteImpactDashboard } from './components/WasteImpactDashboard';
import { APP_CONFIG } from './config/appConfig';
import { fetchGeneratedRecipes } from './services/culinaryApiClient';
import { auth, signInWithGooglePopup, signOutUser } from './services/firebaseClient';
import {
  addPantryItemToFirestore,
  addShoppingItemToFirestore,
  createSafeDocId,
  deletePantryItemFromFirestore,
  deleteSavedRecipeFromFirestore,
  deleteShoppingItemFromFirestore,
  ensureUserKitchenProfile,
  loadAllUserKitchenCollections,
  recordCookedMealRescueInFirestore,
  saveRecipeToFirestore,
  toggleShoppingItemInFirestore,
  updatePantryItemInFirestore,
  updateUserKitchenFiltersInFirestore,
} from './services/firestoreKitchenService';
import type {
  DietaryFilter,
  GeneratedRecipe,
  PantryCategory,
  PantryItemRecord,
  PantrySource,
  RescueLogRecord,
  SavedRecipeRecord,
  ScannedIngredientCandidate,
  ShoppingItemRecord,
  UserKitchenSettings,
} from './types/kitchen';
import { logFunctionCall } from './utils/structuredLogger';

const INITIAL_LOCAL_PANTRY: PantryItemRecord[] = [
  {
    id: 'local_spinach',
    ownerId: 'local',
    name: 'baby spinach',
    quantityLabel: '180g bag',
    category: 'produce',
    daysUntilExpiry: 1,
    estimatedGrams: 180,
    estimatedCostCents: 350,
    source: 'manual',
  },
  {
    id: 'local_tomatoes',
    ownerId: 'local',
    name: 'heirloom tomatoes',
    quantityLabel: '400g (3 ripe)',
    category: 'produce',
    daysUntilExpiry: 2,
    estimatedGrams: 400,
    estimatedCostCents: 475,
    source: 'manual',
  },
  {
    id: 'local_sourdough',
    ownerId: 'local',
    name: 'crusty sourdough bread',
    quantityLabel: '250g half loaf',
    category: 'bakery',
    daysUntilExpiry: 2,
    estimatedGrams: 250,
    estimatedCostCents: 325,
    source: 'manual',
  },
  {
    id: 'local_garlic',
    ownerId: 'local',
    name: 'fresh parsley & garlic',
    quantityLabel: '1 bunch + 4 cloves',
    category: 'produce',
    daysUntilExpiry: 4,
    estimatedGrams: 110,
    estimatedCostCents: 240,
    source: 'manual',
  },
];

const DEFAULT_SETTINGS: UserKitchenSettings = {
  ownerId: 'local',
  displayName: 'Guest Kitchen',
  dietaryFilter: 'all',
  allergenNotes: '',
  maxPrepMinutes: APP_CONFIG.THRESHOLDS.DEFAULT_MAX_PREP_MINUTES,
  totalGramsSaved: 0,
  totalCentsSaved: 0,
  mealsCookedCount: 0,
};

/**
 * Renders the complete Waste-Not Cook zero-waste culinary workspace.
 */
export default function App() {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('kitchen');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [settings, setSettings] = useState<UserKitchenSettings>(DEFAULT_SETTINGS);
  const [pantryItems, setPantryItems] = useState<PantryItemRecord[]>(INITIAL_LOCAL_PANTRY);
  const [savedRecipes, setSavedRecipes] = useState<SavedRecipeRecord[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingItemRecord[]>([]);
  const [rescueLogs, setRescueLogs] = useState<RescueLogRecord[]>([]);

  const [generatedRecipes, setGeneratedRecipes] = useState<GeneratedRecipe[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [recipeError, setRecipeError] = useState('');

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [activeCookingRecipe, setActiveCookingRecipe] = useState<GeneratedRecipe | null>(null);
  const [statusBanner, setStatusBanner] = useState<string>('');

  const filterDebounceRef = useRef<number | null>(null);

  /**
   * Displays a non-intrusive status message banner that auto-clears after 4 seconds.
   */
  const notifyStatus = (message: string): void => {
    setStatusBanner(message);
  };

  useEffect(() => {
    if (!statusBanner) return;
    const timer = window.setTimeout(() => setStatusBanner(''), 4200);
    return () => window.clearTimeout(timer);
  }, [statusBanner]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setSettings(DEFAULT_SETTINGS);
        setPantryItems(INITIAL_LOCAL_PANTRY);
        setSavedRecipes([]);
        setShoppingList([]);
        setRescueLogs([]);
        return;
      }

      try {
        const profile = await ensureUserKitchenProfile(firebaseUser);
        const collections = await loadAllUserKitchenCollections(firebaseUser.uid);
        setSettings(profile);
        setPantryItems(collections.pantry);
        setSavedRecipes(collections.savedRecipes);
        setShoppingList(collections.shoppingList);
        setRescueLogs(collections.rescueLogs);
      } catch (error) {
        notifyStatus(
          error instanceof Error ? error.message : 'Could not load cloud kitchen data.'
        );
      }
    });
    return unsubscribe;
  }, []);

  const savedTitles = useMemo(
    () => new Set(savedRecipes.map((r) => r.title.toLowerCase())),
    [savedRecipes]
  );

  /**
   * Initiates Google Sign-In via popup and hydrates cloud pantry & impact state.
   */
  const handleGoogleSignIn = async (): Promise<void> => {
    setAuthLoading(true);
    try {
      await signInWithGooglePopup();
      notifyStatus('Signed in with Google. Your pantry, saved recipes, and impact are synced.');
    } catch (error) {
      notifyStatus(
        error instanceof Error ? error.message : 'Google Sign-In was cancelled or blocked.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  /**
   * Signs out of Firebase Authentication and restores local guest session state.
   */
  const handleSignOut = async (): Promise<void> => {
    await signOutUser();
    notifyStatus('Signed out. Switched to local kitchen session.');
  };

  /**
   * Updates dietary, allergen, and max-prep-time filters with >= 1.2s debounced Firestore write.
   */
  const handleUpdateFilters = (next: {
    dietaryFilter: DietaryFilter;
    allergenNotes: string;
    maxPrepMinutes: number;
  }): void => {
    setSettings((prev) => ({
      ...prev,
      dietaryFilter: next.dietaryFilter,
      allergenNotes: next.allergenNotes,
      maxPrepMinutes: next.maxPrepMinutes,
    }));

    if (user && authReady) {
      if (filterDebounceRef.current) {
        window.clearTimeout(filterDebounceRef.current);
      }
      const uid = user.uid;
      filterDebounceRef.current = window.setTimeout(() => {
        void updateUserKitchenFiltersInFirestore(uid, next);
      }, 1200);
    }
  };

  /**
   * Explicit user action to load 4 sample expiring items into an empty signed-in cloud pantry.
   */
  const handleSeedStarterCloudPantry = async (): Promise<void> => {
    if (!user) return;
    logFunctionCall({
      functionName: 'App.handleSeedStarterCloudPantry',
      moduleName: 'App',
      inputSummary: { uid: user.uid },
      status: 'started',
    });
    const created: PantryItemRecord[] = [];
    for (const sample of INITIAL_LOCAL_PANTRY) {
      const added = await addPantryItemToFirestore(user.uid, {
        name: sample.name,
        quantityLabel: sample.quantityLabel,
        category: sample.category,
        daysUntilExpiry: sample.daysUntilExpiry,
        estimatedGrams: sample.estimatedGrams,
        estimatedCostCents: sample.estimatedCostCents,
        source: 'manual',
      });
      created.push(added);
    }
    setPantryItems((prev) => [...created, ...prev]);
    notifyStatus('Loaded 4 starter expiring ingredients into your cloud pantry.');
  };

  /**
   * Adds a manually entered ingredient to Firestore (if signed in) or local state.
   */
  const handleAddManualPantryItem = async (input: {
    name: string;
    quantityLabel: string;
    category: PantryCategory;
    daysUntilExpiry: number;
    estimatedGrams: number;
    estimatedCostCents: number;
  }): Promise<void> => {
    if (user) {
      const added = await addPantryItemToFirestore(user.uid, {
        ...input,
        source: 'manual',
      });
      setPantryItems((prev) => [...prev, added]);
    } else {
      const localRecord: PantryItemRecord = {
        id: createSafeDocId('local'),
        ownerId: 'local',
        ...input,
        source: 'manual',
      };
      setPantryItems((prev) => [...prev, localRecord]);
    }
    notifyStatus(`Added ${input.name} to pantry.`);
  };

  /**
   * Imports batch-detected ingredients from the Fridge or Receipt Camera Scanner.
   */
  const handleImportScannedCandidates = async (
    candidates: ScannedIngredientCandidate[],
    source: PantrySource
  ): Promise<void> => {
    if (user) {
      const addedRecords: PantryItemRecord[] = [];
      for (const candidate of candidates) {
        const saved = await addPantryItemToFirestore(user.uid, {
          ...candidate,
          source,
        });
        addedRecords.push(saved);
      }
      setPantryItems((prev) => [...addedRecords, ...prev]);
    } else {
      const localRecords: PantryItemRecord[] = candidates.map((c) => ({
        id: createSafeDocId('scan'),
        ownerId: 'local',
        ...c,
        source,
      }));
      setPantryItems((prev) => [...localRecords, ...prev]);
    }
    notifyStatus(`Imported ${candidates.length} scanned ingredients with spoilage estimates.`);
  };

  /**
   * Adjusts spoilage days remaining on a pantry item.
   */
  const handleAdjustPantryExpiry = async (
    item: PantryItemRecord,
    newDays: number
  ): Promise<void> => {
    const clampedDays = Math.max(-30, Math.min(365, newDays));
    setPantryItems((prev) =>
      prev.map((p) => (p.id === item.id ? { ...p, daysUntilExpiry: clampedDays } : p))
    );
    if (user) {
      await updatePantryItemInFirestore(user.uid, item.id, clampedDays, item.quantityLabel);
    }
  };

  /**
   * Removes an ingredient from the pantry.
   */
  const handleDeletePantryItem = async (itemId: string): Promise<void> => {
    setPantryItems((prev) => prev.filter((p) => p.id !== itemId));
    if (user) {
      await deletePantryItemFromFirestore(user.uid, itemId);
    }
  };

  /**
   * Calls the server-side Gemini AI Recipe Engine and ranks results by spoilage urgency.
   */
  const handleGenerateRecipes = async (): Promise<void> => {
    if (pantryItems.length === 0) {
      notifyStatus('Add or scan at least one ingredient before generating recipes.');
      return;
    }
    setIsGenerating(true);
    setRecipeError('');
    try {
      const recipes = await fetchGeneratedRecipes({
        pantryItems,
        dietaryFilter: settings.dietaryFilter,
        allergenNotes: settings.allergenNotes,
        maxPrepMinutes: settings.maxPrepMinutes,
      });
      setGeneratedRecipes(recipes);
      setActiveSection('kitchen');
    } catch (error) {
      setRecipeError(
        error instanceof Error ? error.message : 'Could not generate recipes right now.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  /**
   * Bookmarks an AI-generated recipe into Firestore or local session state.
   */
  const handleBookmarkRecipe = async (recipe: GeneratedRecipe): Promise<void> => {
    if (savedTitles.has(recipe.title.toLowerCase())) return;
    if (user) {
      const saved = await saveRecipeToFirestore(user.uid, recipe);
      setSavedRecipes((prev) => [saved, ...prev]);
    } else {
      const localSaved: SavedRecipeRecord = {
        id: createSafeDocId('saved'),
        ownerId: 'local',
        title: recipe.title,
        summary: recipe.summary,
        readyInMinutes: recipe.readyInMinutes,
        servings: recipe.servings,
        caloriesPerServing: recipe.macros.calories,
        proteinGrams: recipe.macros.proteinGrams,
        carbsGrams: recipe.macros.carbsGrams,
        fatGrams: recipe.macros.fatGrams,
        rescuedCount: recipe.rescuedIngredients.length,
        estimatedGramsSaved: recipe.estimatedGramsSaved,
        estimatedCentsSaved: recipe.estimatedCentsSaved,
        zeroWasteTip: recipe.zeroWasteChefTip,
        ingredientsList: recipe.ingredients.map((i) => `${i.amount} ${i.name}`),
        stepsList: recipe.steps.map((s) => s.instruction),
        stepTimersSeconds: recipe.steps.map((s) => s.timerSeconds),
      };
      setSavedRecipes((prev) => [localSaved, ...prev]);
    }
    notifyStatus(`Bookmarked "${recipe.title}".`);
  };

  /**
   * Deletes a bookmarked recipe.
   */
  const handleDeleteSavedRecipe = async (recipeId: string): Promise<void> => {
    setSavedRecipes((prev) => prev.filter((r) => r.id !== recipeId));
    if (user) {
      await deleteSavedRecipeFromFirestore(user.uid, recipeId);
    }
  };

  /**
   * Adds missed ingredients from a recipe card to the 1-tap shopping list.
   */
  const handleAddMissedToShopping = async (
    recipeTitle: string,
    missed: GeneratedRecipe['missedIngredients']
  ): Promise<void> => {
    const newItems: ShoppingItemRecord[] = [];
    for (const m of missed) {
      const label = `${m.amount} ${m.name}`.trim();
      if (user) {
        const added = await addShoppingItemToFirestore(user.uid, {
          name: label,
          recipeTitle,
          substituteHint: m.smartSubstitute,
        });
        newItems.push(added);
      } else {
        newItems.push({
          id: createSafeDocId('shop'),
          ownerId: 'local',
          name: label,
          recipeTitle,
          checked: false,
          substituteHint: m.smartSubstitute,
        });
      }
    }
    setShoppingList((prev) => [...newItems, ...prev]);
    notifyStatus(`Added ${newItems.length} item(s) to your Shopping List.`);
  };

  /**
   * Adds a custom grocery item directly from the Shopping view.
   */
  const handleAddCustomShoppingItem = async (name: string): Promise<void> => {
    if (user) {
      const added = await addShoppingItemToFirestore(user.uid, {
        name,
        recipeTitle: '',
        substituteHint: '',
      });
      setShoppingList((prev) => [added, ...prev]);
    } else {
      setShoppingList((prev) => [
        {
          id: createSafeDocId('shop'),
          ownerId: 'local',
          name,
          recipeTitle: '',
          checked: false,
          substituteHint: '',
        },
        ...prev,
      ]);
    }
  };

  /**
   * Toggles checked state on a shopping list item.
   */
  const handleToggleShoppingItem = async (item: ShoppingItemRecord): Promise<void> => {
    const nextChecked = !item.checked;
    setShoppingList((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, checked: nextChecked } : i))
    );
    if (user) {
      await toggleShoppingItemInFirestore(user.uid, item.id, nextChecked);
    }
  };

  /**
   * Removes an item from the shopping list.
   */
  const handleDeleteShoppingItem = async (shopId: string): Promise<void> => {
    setShoppingList((prev) => prev.filter((i) => i.id !== shopId));
    if (user) {
      await deleteShoppingItemFromFirestore(user.uid, shopId);
    }
  };

  /**
   * Moves all checked shopping list items straight into the active Pantry with a 7-day freshness default.
   */
  const handleMoveCheckedShoppingToPantry = async (): Promise<void> => {
    const checkedItems = shoppingList.filter((i) => i.checked);
    if (checkedItems.length === 0) return;

    for (const item of checkedItems) {
      await handleAddManualPantryItem({
        name: item.name,
        quantityLabel: '1 pack',
        category: 'other',
        daysUntilExpiry: 7,
        estimatedGrams: 250,
        estimatedCostCents: 350,
      });
      await handleDeleteShoppingItem(item.id);
    }
    notifyStatus(`Moved ${checkedItems.length} purchased item(s) to Pantry.`);
  };

  /**
   * Records a finished rescue meal from Hands-Free Cooking Mode, updating grams & money saved
   * and optionally removing rescued expiring items from the pantry.
   */
  const handleCompleteMealRescue = async (
    recipe: GeneratedRecipe,
    consumeRescuedFromPantry: boolean
  ): Promise<void> => {
    const rescuedSummary =
      recipe.rescuedIngredients.length > 0
        ? `Rescued ${recipe.rescuedIngredients.join(', ')}`
        : 'Cooked zero-waste pantry meal';

    if (user) {
      const logRecord = await recordCookedMealRescueInFirestore(user.uid, {
        recipeTitle: recipe.title,
        gramsSaved: recipe.estimatedGramsSaved,
        centsSaved: recipe.estimatedCentsSaved,
        rescuedSummary,
      });
      setRescueLogs((prev) => [logRecord, ...prev]);
    } else {
      const localLog: RescueLogRecord = {
        id: createSafeDocId('rescue'),
        ownerId: 'local',
        recipeTitle: recipe.title,
        gramsSaved: recipe.estimatedGramsSaved,
        centsSaved: recipe.estimatedCentsSaved,
        rescuedSummary,
        cookedAtIso: new Date().toISOString(),
      };
      setRescueLogs((prev) => [localLog, ...prev]);
    }

    setSettings((prev) => ({
      ...prev,
      totalGramsSaved: prev.totalGramsSaved + recipe.estimatedGramsSaved,
      totalCentsSaved: prev.totalCentsSaved + recipe.estimatedCentsSaved,
      mealsCookedCount: prev.mealsCookedCount + 1,
    }));

    if (consumeRescuedFromPantry && recipe.rescuedIngredients.length > 0) {
      const rescuedLower = recipe.rescuedIngredients.map((r) => r.toLowerCase());
      const matchingPantry = pantryItems.filter((item) =>
        rescuedLower.some(
          (r) =>
            r.includes(item.name.toLowerCase()) || item.name.toLowerCase().includes(r)
        )
      );
      for (const matched of matchingPantry) {
        await handleDeletePantryItem(matched.id);
      }
    }

    notifyStatus(
      `Logged "${recipe.title}" — saved ${recipe.estimatedGramsSaved}g and $${(
        recipe.estimatedCentsSaved / 100
      ).toFixed(2)}!`
    );
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <TopNavHeader
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          user={user}
          authLoading={authLoading}
          onSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
        />

        {statusBanner && (
          <div className="max-w-7xl mx-auto w-full px-6 pt-4">
            <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between gap-4">
              <span>{statusBanner}</span>
              <button
                type="button"
                onClick={() => setStatusBanner('')}
                className="text-emerald-800 hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {user && pantryItems.length === 0 && (
          <div className="max-w-7xl mx-auto w-full px-6 pt-4">
            <div className="px-4 py-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-3">
              <span>
                Your cloud pantry is currently empty. Scan your fridge or load 4 sample expiring
                ingredients to test recipe generation immediately.
              </span>
              <button
                type="button"
                onClick={handleSeedStarterCloudPantry}
                className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Load 4 Starter Ingredients
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 pb-12">
          {activeSection === 'kitchen' && (
            <>
              <KitchenHeroAndFilters
                pantryItems={pantryItems}
                dietaryFilter={settings.dietaryFilter}
                allergenNotes={settings.allergenNotes}
                maxPrepMinutes={settings.maxPrepMinutes}
                isGenerating={isGenerating}
                isSignedIn={Boolean(user)}
                userDisplayName={settings.displayName}
                onChangeFilters={handleUpdateFilters}
                onGenerateRecipes={handleGenerateRecipes}
                onOpenScanner={() => setIsScannerOpen(true)}
              />

              <RecipeResultsGrid
                recipes={generatedRecipes}
                isGenerating={isGenerating}
                errorMessage={recipeError}
                pantryItems={pantryItems}
                dietaryFilter={settings.dietaryFilter}
                allergenNotes={settings.allergenNotes}
                savedTitles={savedTitles}
                onStartCooking={(recipe) => setActiveCookingRecipe(recipe)}
                onBookmarkRecipe={handleBookmarkRecipe}
                onAddMissedToShopping={handleAddMissedToShopping}
              />

              <PantryInventorySection
                pantryItems={pantryItems}
                onAddManualItem={handleAddManualPantryItem}
                onAdjustExpiry={handleAdjustPantryExpiry}
                onDeleteItem={handleDeletePantryItem}
                onOpenScanner={() => setIsScannerOpen(true)}
              />
            </>
          )}

          {activeSection === 'pantry' && (
            <PantryInventorySection
              pantryItems={pantryItems}
              onAddManualItem={handleAddManualPantryItem}
              onAdjustExpiry={handleAdjustPantryExpiry}
              onDeleteItem={handleDeletePantryItem}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {activeSection === 'shopping' && (
            <ShoppingListSection
              items={shoppingList}
              onAddShoppingItem={handleAddCustomShoppingItem}
              onToggleItem={handleToggleShoppingItem}
              onDeleteItem={handleDeleteShoppingItem}
              onMoveCheckedToPantry={handleMoveCheckedShoppingToPantry}
            />
          )}

          {activeSection === 'saved' && (
            <SavedRecipesSection
              savedRecipes={savedRecipes}
              onCookSavedRecipe={(recipe) => setActiveCookingRecipe(recipe)}
              onDeleteSavedRecipe={handleDeleteSavedRecipe}
            />
          )}

          {activeSection === 'impact' && (
            <WasteImpactDashboard
              settings={settings}
              rescueLogs={rescueLogs}
              pantryItems={pantryItems}
              onSwitchToKitchen={() => setActiveSection('kitchen')}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white py-5 px-6">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>Waste-Not Cook · Zero-Waste Home Kitchen Companion</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setIsScannerOpen(true)}
                className="hover:text-slate-900 cursor-pointer"
              >
                Scan Fridge or Receipt
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('impact')}
                className="hover:text-slate-900 cursor-pointer"
              >
                Food &amp; Money Saved Ledger
              </button>
            </div>
          </div>
        </footer>

        <FridgeReceiptScannerModal
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          onImportCandidates={handleImportScannedCandidates}
        />

        <HandsFreeCookingModal
          recipe={activeCookingRecipe}
          onClose={() => setActiveCookingRecipe(null)}
          onCompleteMealRescue={handleCompleteMealRescue}
        />
      </div>
    </ErrorBoundary>
  );
}
