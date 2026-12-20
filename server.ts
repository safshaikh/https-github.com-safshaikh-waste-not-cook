/**
 * Express full-stack application server mounting server-side Gemini API endpoints
 * (/api/recipes/generate, /api/recipes/substitute, /api/pantry/scan-image) and
 * serving the React Vite frontend on port 3000.
 */

import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { APP_CONFIG, DIETARY_FILTERS } from './src/config/appConfig.ts';
import type { DietaryFilter } from './src/types/kitchen.ts';
import { logFunctionCall } from './src/utils/structuredLogger.ts';
import { generateZeroWasteRecipes } from './src/server/recipeEngineService.ts';
import { generateSmartSubstitution } from './src/server/smartSubstitutionService.ts';
import { scanKitchenImage } from './src/server/multimodalScanService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Formats upstream Gemini API errors into clear, actionable client messages without
 * leaking stack traces or secrets.
 */
function formatApiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('GEMINI_API_KEY')) {
    return {
      status: 403,
      message:
        'Gemini API key error. Please check or select your API key in the Settings > Secrets panel.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API quota reached. Please wait a moment or attach a billing-enabled key in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unexpected server error while processing culinary AI request.',
  };
}

/**
 * Bootstraps and starts the Express HTTP server on port 3000 with Vite middleware
 * in development or static dist assets in production.
 */
async function startServer(): Promise<void> {
  logFunctionCall({
    functionName: 'startServer',
    moduleName: 'server',
    inputSummary: { nodeEnv: process.env.NODE_ENV || 'development' },
    status: 'started',
  });

  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: APP_CONFIG.APP_NAME });
  });

  app.post('/api/recipes/generate', async (req, res) => {
    try {
      const { pantryItems, dietaryFilter, allergenNotes, maxPrepMinutes } = req.body ?? {};
      if (!Array.isArray(pantryItems) || pantryItems.length === 0) {
        res.status(400).json({ error: 'Provide at least one pantry ingredient to generate recipes.' });
        return;
      }

      const sanitizedItems = pantryItems.slice(0, 40).map((item: Record<string, unknown>) => ({
        name: String(item.name || '').trim().slice(0, APP_CONFIG.VALIDATION_LIMITS.ITEM_NAME_MAX_LEN),
        quantityLabel: String(item.quantityLabel || '1 unit')
          .trim()
          .slice(0, APP_CONFIG.VALIDATION_LIMITS.QUANTITY_LABEL_MAX_LEN),
        daysUntilExpiry: Number.isFinite(Number(item.daysUntilExpiry))
          ? Math.max(-30, Math.min(365, Math.round(Number(item.daysUntilExpiry))))
          : 3,
        estimatedGrams: Number.isFinite(Number(item.estimatedGrams))
          ? Math.max(10, Math.min(25000, Math.round(Number(item.estimatedGrams))))
          : 200,
        estimatedCostCents: Number.isFinite(Number(item.estimatedCostCents))
          ? Math.max(0, Math.min(100000, Math.round(Number(item.estimatedCostCents))))
          : 250,
      })).filter((i) => i.name.length > 0);

      if (sanitizedItems.length === 0) {
        res.status(400).json({ error: 'Ingredient names cannot be empty.' });
        return;
      }

      const validDiet: DietaryFilter = (DIETARY_FILTERS as readonly string[]).includes(
        String(dietaryFilter)
      )
        ? (dietaryFilter as DietaryFilter)
        : 'all';

      const clampedMinutes = Number.isFinite(Number(maxPrepMinutes))
        ? Math.max(
            APP_CONFIG.THRESHOLDS.MIN_PREP_MINUTES,
            Math.min(APP_CONFIG.THRESHOLDS.MAX_PREP_MINUTES, Math.round(Number(maxPrepMinutes)))
          )
        : APP_CONFIG.THRESHOLDS.DEFAULT_MAX_PREP_MINUTES;

      const recipes = await generateZeroWasteRecipes({
        pantryItems: sanitizedItems,
        dietaryFilter: validDiet,
        allergenNotes: String(allergenNotes || '').slice(
          0,
          APP_CONFIG.VALIDATION_LIMITS.ALLERGEN_NOTES_MAX_LEN
        ),
        maxPrepMinutes: clampedMinutes,
      });

      res.json({ recipes });
    } catch (error) {
      const formatted = formatApiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/recipes/substitute', async (req, res) => {
    try {
      const { missingIngredient, recipeTitle, availableIngredients, dietaryFilter, allergenNotes } =
        req.body ?? {};
      const cleanMissing = String(missingIngredient || '').trim().slice(0, 100);
      if (!cleanMissing) {
        res.status(400).json({ error: 'missingIngredient is required.' });
        return;
      }

      const available = Array.isArray(availableIngredients)
        ? availableIngredients.slice(0, 40).map((x) => String(x || '').trim().slice(0, 80)).filter(Boolean)
        : [];

      const substitution = await generateSmartSubstitution({
        missingIngredient: cleanMissing,
        recipeTitle: String(recipeTitle || 'Home Recipe').slice(0, 120),
        availableIngredients: available,
        dietaryFilter: String(dietaryFilter || 'all').slice(0, 32),
        allergenNotes: String(allergenNotes || '').slice(0, 160),
      });

      res.json({ substitution });
    } catch (error) {
      const formatted = formatApiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/pantry/scan-image', async (req, res) => {
    try {
      const { base64Data, mimeType, scanMode } = req.body ?? {};
      const cleanData = String(base64Data || '').trim();
      const cleanMime = String(mimeType || 'image/jpeg').trim();
      if (!cleanData) {
        res.status(400).json({ error: 'Image base64Data is required.' });
        return;
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(cleanMime)) {
        res.status(400).json({ error: 'Unsupported image format. Please upload JPEG, PNG, or WebP.' });
        return;
      }
      if (cleanData.length > APP_CONFIG.THRESHOLDS.MAX_IMAGE_PAYLOAD_BYTES * 1.4) {
        res.status(413).json({ error: 'Image is too large. Please upload an image under 6 MB.' });
        return;
      }

      const items = await scanKitchenImage({
        base64Data: cleanData,
        mimeType: cleanMime,
        scanMode: scanMode === 'receipt' ? 'receipt' : 'fridge',
      });

      res.json({ items });
    } catch (error) {
      const formatted = formatApiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    logFunctionCall({
      functionName: 'startServer',
      moduleName: 'server',
      inputSummary: { port: PORT },
      outputSummary: { listening: true },
      status: 'completed',
    });
  });
}

startServer();
