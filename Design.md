# Waste-Not Cook — System Architecture & Feature Design (`Design.md`)

## 1. Overview & Evolution from `safshaikh/waste-not-cook`

The original `safshaikh/waste-not-cook` repository is a frontend-only React + Vite prototype with a tag-based `IngredientInput`, three hardcoded mock recipes filtered by simple string matching, and a simulated `RecipeModal` with placeholder copy.

**Waste-Not Cook** upgrades that concept into a full-stack, zero-waste culinary workspace powered by server-side Gemini Interactions API (`@google/genai`) and persistent Firebase Firestore + Google Sign-In.

---

## 2. Central Configuration & Structured JSON Logging

- **Central Configuration (`/src/config/appConfig.ts`)**: Single source of truth for all Gemini model names (`gemini-helium`), thinking levels (`low`), spoilage urgency thresholds (`URGENT_EXPIRY_DAYS: 2`, `SOON_EXPIRY_DAYS: 5`), validation bounds synchronized verbatim with `firebase-blueprint.json` and `firestore.rules`, pantry staples, and generated culinary photography assets.
- **Structured JSON Logger (`/src/utils/structuredLogger.ts`)**: Emits structured JSON log records for all application function calls (`event: "function_call"`) and all server-side Gemini Interactions API calls (`event: "gemini_call"`, recording `model`, `prompt`, `config`, `output`, `durationMs`, and `status`).
- **Secrets Discipline**: `GEMINI_API_KEY` is read exclusively server-side via `process.env.GEMINI_API_KEY` inside `/src/server/geminiClient.ts` and never exposed to client bundles or UI fields.

---

## 3. Feature Modules (One File Per Feature)

### A. Server-Side AI Features (`/server.ts` & `/src/server/*`)

1. **Shared Gemini Client (`/src/server/geminiClient.ts`)**
   - Initializes `GoogleGenAI` server-side with `httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }`.
2. **Real AI Recipe Engine & Spoilage Urgency Ranking (`/src/server/recipeEngineService.ts`)**
   - Endpoint: `POST /api/recipes/generate`
   - Uses `ai.interactions.create` with structured JSON Schema (`response_format`) to generate step-by-step zero-waste recipes tailored to pantry items, spoilage countdowns, dietary preferences, allergen exclusions, and max prep time.
   - Deterministically ranks generated recipes by **Use-It-First Urgency Score** (`computeRecipeUrgencyScore`) so dishes rescuing items expiring within 48 hours appear first.
   - Includes per-serving macros (`calories`, `proteinGrams`, `carbsGrams`, `fatGrams`), per-step timer durations (`timerSeconds`), and a **Zero-Waste Chef Tip** for herb stems, peels, rinds, or stale bread.
3. **Smart Substitution — "Cook Without Shopping" (`/src/server/smartSubstitutionService.ts`)**
   - Endpoint: `POST /api/recipes/substitute`
   - Computes real culinary replacements, swap ratios, and flavor notes for missing ingredients using only what the cook already has in their pantry plus household staples.
4. **Multimodal Fridge & Grocery Receipt Camera Scanner (`/src/server/multimodalScanService.ts`)**
   - Endpoint: `POST /api/pantry/scan-image`
   - Accepts photos from live device camera capture, disk upload, or the sample refrigerator photo (`fridge` vision mode or `receipt` OCR mode) and extracts edible ingredients, quantities, categories, estimated spoilage countdown (`daysUntilExpiry`), grams, and cost in cents.

### B. Persistence & Security Architecture (`/src/services/*`, `/firebase-blueprint.json`, `/firestore.rules`)

5. **Firebase Client & Error Handling (`/src/services/firebaseClient.ts`)**
   - Initializes Firebase Auth (Google Sign-In via `signInWithPopup`) and Firestore (`getFirestore(app, firebaseConfig.firestoreDatabaseId)`), runs startup `testConnection()`, and wraps all database errors via `handleFirestoreError` (`FirestoreErrorInfo` JSON).
6. **Firestore Kitchen Repository (`/src/services/firestoreKitchenService.ts`)**
   - Persists `/users/{userId}` (dietary/allergen/time filters and cumulative savings without storing email/phone PII), `/users/{userId}/pantryItems/{itemId}`, `/users/{userId}/savedRecipes/{recipeId}`, `/users/{userId}/shoppingItems/{shopId}`, and `/users/{userId}/rescueLogs/{logId}` (committed atomically with user cumulative savings via `writeBatch`).
7. **Culinary API Client (`/src/services/culinaryApiClient.ts`)**
   - Typed browser HTTP gateway to `/api/recipes/generate`, `/api/recipes/substitute`, and `/api/pantry/scan-image`.

### C. Frontend Feature Components (`/src/components/*`)

8. **Top Bar Navigation (`/src/components/TopNavHeader.tsx`)**
   - Strict 3-zone header (`Waste-Not Cook` wordmark, 5 single-line workspace links, and Google Sign-In/Sign-Out action).
9. **Kitchen Hero & Filter Bar (`/src/components/KitchenHeroAndFilters.tsx`)**
   - Split hero with Use-It-First urgency snapshot, dietary segmented filter, max prep time selector, allergen exclusion input (debounced `>= 1.2s`), and scanner/recipe triggers.
10. **Multimodal Fridge & Receipt Scanner Modal (`/src/components/FridgeReceiptScannerModal.tsx`)**
    - Supports live webcam/phone camera capture, file upload, and 1-click sample refrigerator scan with editable spoilage days prior to pantry import.
11. **Pantry & Spoilage Countdown Table (`/src/components/PantryInventorySection.tsx`)**
    - High-density inventory table automatically ordered by spoilage urgency (`daysUntilExpiry`), featuring manual add, urgency filtering, inline `-1d / +1d` adjustments, and removal.
12. **Expiry-Ranked Recipe Grid & Live Smart Substitutions (`/src/components/RecipeResultsGrid.tsx`)**
    - Displays ranked AI recipes, macros, ingredient rescue indicators, inline & on-demand Smart Substitutions, Zero-Waste Chef Tips, bookmarking, and 1-Tap Shopping List additions.
13. **Hands-Free Step-by-Step Cooking Mode (`/src/components/HandsFreeCookingModal.tsx`)**
    - Focused cooking dialog with built-in step timers, Web Audio completion chime, optional browser speech synthesis read-aloud, keyboard arrow navigation, and 1-click meal rescue logging.
14. **1-Tap Shopping List & Bookmarked Recipes (`/src/components/ShoppingAndSavedSection.tsx`)**
    - Persistent grocery checklist with zero-trip swap hints, 1-click move-checked-to-pantry workflow, and saved recipes library launching directly into Hands-Free Cooking Mode.
15. **Food & Money Saved Impact Dashboard (`/src/components/WasteImpactDashboard.tsx`)**
    - Tracks rescued grams/kg, dollars saved, zero-waste meals cooked, avoided CO₂e landfill impact, rescue ledger history, and the Zero-Waste Scrap Broth protocol.
16. **Error Boundary (`/src/components/ErrorBoundary.tsx`)**
    - Decodes structured `FirestoreErrorInfo` exceptions and provides clean workspace recovery.
