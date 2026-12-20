/**
 * Central configuration file defining Gemini model names, validation bounds,
 * expiry urgency thresholds, default staples, and visual asset paths.
 */

export const APP_CONFIG = {
  APP_NAME: 'Waste-Not Cook',
  MODELS: {
    RECIPE_ENGINE: 'gemini-helium',
    MULTIMODAL_SCANNER: 'gemini-helium',
    SMART_SUBSTITUTION: 'gemini-helium',
    THINKING_LEVEL: 'low' as const,
  },
  THRESHOLDS: {
    URGENT_EXPIRY_DAYS: 2,
    SOON_EXPIRY_DAYS: 5,
    MAX_IMAGE_PAYLOAD_BYTES: 6 * 1024 * 1024,
    MAX_PANTRY_QUERY_LIMIT: 50,
    MAX_RECIPES_QUERY_LIMIT: 30,
    MAX_SHOPPING_QUERY_LIMIT: 50,
    MAX_RESCUE_LOGS_LIMIT: 30,
    DEFAULT_MAX_PREP_MINUTES: 45,
    MIN_PREP_MINUTES: 5,
    MAX_PREP_MINUTES: 180,
    RECIPES_PER_GENERATION: 3,
  },
  VALIDATION_LIMITS: {
    ID_MAX_LEN: 128,
    ID_REGEX: /^[a-zA-Z0-9_-]+$/,
    DISPLAY_NAME_MAX_LEN: 80,
    DIETARY_FILTER_MAX_LEN: 32,
    ALLERGEN_NOTES_MAX_LEN: 160,
    ITEM_NAME_MAX_LEN: 80,
    QUANTITY_LABEL_MAX_LEN: 40,
    CATEGORY_MAX_LEN: 24,
    SOURCE_MAX_LEN: 16,
    RECIPE_TITLE_MAX_LEN: 120,
    RECIPE_SUMMARY_MAX_LEN: 400,
    ZERO_WASTE_TIP_MAX_LEN: 500,
    SHOPPING_NAME_MAX_LEN: 100,
    SUBSTITUTE_HINT_MAX_LEN: 240,
    RESCUE_SUMMARY_MAX_LEN: 240,
    MAX_INGREDIENTS_ARRAY: 25,
    MAX_INGREDIENT_LINE_LEN: 160,
    MAX_STEPS_ARRAY: 20,
    MAX_STEP_LINE_LEN: 500,
  },
  PANTRY_STAPLES: ['olive oil', 'kosher salt', 'black pepper', 'water'],
  ASSETS: {
    HERO_KITCHEN: '/src/assets/images/hero_rescue_kitchen_1797779691093.jpg',
    FRIDGE_SCAN: '/src/assets/images/fridge_scan_preview_1797779693624.jpg',
    SCRAP_BROTH: '/src/assets/images/culinary_scrap_broth_1797779693462.jpg',
  },
} as const;

export const DIETARY_FILTERS = [
  'all',
  'vegetarian',
  'vegan',
  'gluten-free',
  'dairy-free',
  'high-protein',
] as const;

export const PANTRY_CATEGORIES = [
  'produce',
  'protein',
  'dairy',
  'grain',
  'condiment',
  'bakery',
  'other',
] as const;
