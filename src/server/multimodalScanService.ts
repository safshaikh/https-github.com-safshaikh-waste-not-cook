/**
 * Multimodal Fridge & Grocery Receipt Camera Scan service using Gemini Interactions API
 * to detect edible ingredients, quantities, spoilage countdowns, and estimated value.
 */

import { APP_CONFIG } from '../config/appConfig.ts';
import type { ScannedIngredientCandidate } from '../types/kitchen.ts';
import { logFunctionCall, logGeminiCall } from '../utils/structuredLogger.ts';
import { getServerGeminiClient } from './geminiClient.ts';

export interface ScanImageInput {
  base64Data: string;
  mimeType: string;
  scanMode: 'fridge' | 'receipt';
}

const SCANNED_INGREDIENTS_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Clean lowercase culinary ingredient name (e.g., baby spinach, whole milk).',
      },
      quantityLabel: {
        type: 'string',
        description: 'Estimated quantity label (e.g., 1 bag, 250g, 3 tomatoes).',
      },
      category: {
        type: 'string',
        enum: ['produce', 'protein', 'dairy', 'grain', 'condiment', 'bakery', 'other'],
      },
      daysUntilExpiry: {
        type: 'integer',
        description:
          'Estimated days until spoilage based on visible freshness or typical shelf life.',
      },
      estimatedGrams: {
        type: 'integer',
        description: 'Estimated edible weight in grams.',
      },
      estimatedCostCents: {
        type: 'integer',
        description: 'Receipt line price in US cents if visible, or typical grocery cost in cents.',
      },
    },
    required: [
      'name',
      'quantityLabel',
      'category',
      'daysUntilExpiry',
      'estimatedGrams',
      'estimatedCostCents',
    ],
  },
};

/**
 * Analyzes an uploaded or camera-captured fridge/counter/receipt image via Gemini
 * multimodal input and returns structured pantry items with spoilage estimates.
 */
export async function scanKitchenImage(
  input: ScanImageInput
): Promise<ScannedIngredientCandidate[]> {
  const startedAt = Date.now();
  logFunctionCall({
    functionName: 'scanKitchenImage',
    moduleName: 'multimodalScanService',
    inputSummary: {
      mimeType: input.mimeType,
      scanMode: input.scanMode,
      base64Length: input.base64Data.length,
    },
    status: 'started',
  });

  const ai = getServerGeminiClient();
  const model = APP_CONFIG.MODELS.MULTIMODAL_SCANNER;
  const cleanBase64 = input.base64Data.replace(/^data:[^;]+;base64,/, '');

  const promptText =
    input.scanMode === 'receipt'
      ? 'Extract every edible food or grocery ingredient line item from this grocery receipt image. Normalize brand abbreviations into clear culinary ingredient names, capture the price in cents when shown, and estimate daysUntilExpiry and edible grams.'
      : 'Detect every visible edible ingredient in this refrigerator or kitchen counter photo. Assess visible ripeness or wilting to estimate realistic daysUntilExpiry, quantityLabel, category, edible grams, and grocery value in cents.';

  const systemInstruction =
    'You are a computer-vision kitchen inventory analyst. Return only real food ingredients visible or listed in the image. Never include non-food household items like paper towels or detergent.';

  const config = {
    system_instruction: systemInstruction,
    generation_config: { thinking_level: APP_CONFIG.MODELS.THINKING_LEVEL },
    store: false,
  };

  try {
    const interaction = await ai.interactions.create({
      model,
      input: [
        {
          type: 'image',
          mime_type: input.mimeType,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: promptText,
        },
      ],
      ...config,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: SCANNED_INGREDIENTS_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim() || '[]';
    const items = JSON.parse(rawText) as ScannedIngredientCandidate[];

    logGeminiCall({
      operation: 'scanKitchenImage',
      model,
      prompt: `[${input.scanMode} image: ${input.mimeType}, ${cleanBase64.length} base64 chars] ${promptText}`,
      config,
      output: items,
      durationMs: Date.now() - startedAt,
      status: 'completed',
    });

    return items;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logGeminiCall({
      operation: 'scanKitchenImage',
      model,
      prompt: `[${input.scanMode} image: ${input.mimeType}] ${promptText}`,
      config,
      output: null,
      durationMs: Date.now() - startedAt,
      status: 'failed',
      errorMessage: message,
    });
    throw error;
  }
}
