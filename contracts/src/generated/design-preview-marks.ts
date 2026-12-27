// Generated from contracts/schemas/design-preview-marks.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designPreviewMarks } from './design-preview-marks.validator.js';

export const designPreviewMarksSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-preview-marks.schema.json",
  "title": "DesignPreviewMarks",
  "description": "Outlined elements in original viewport coordinates.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "width",
    "height",
    "rects",
    "scrolled"
  ],
  "properties": {
    "width": {
      "type": "integer",
      "minimum": 1,
      "maximum": 16384
    },
    "height": {
      "type": "integer",
      "minimum": 1,
      "maximum": 16384
    },
    "rects": {
      "type": "array",
      "maxItems": 32,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "x",
          "y",
          "w",
          "h"
        ],
        "properties": {
          "x": {
            "type": "number",
            "minimum": -10000000,
            "maximum": 10000000
          },
          "y": {
            "type": "number",
            "minimum": -10000000,
            "maximum": 10000000
          },
          "w": {
            "type": "number",
            "minimum": -10000000,
            "maximum": 10000000
          },
          "h": {
            "type": "number",
            "minimum": -10000000,
            "maximum": 10000000
          }
        }
      }
    },
    "scrolled": {
      "type": "boolean"
    }
  }
} as const;

export type DesignPreviewMarks = FromSchema<typeof designPreviewMarksSchema>;

export const checkDesignPreviewMarks: Check<DesignPreviewMarks> = /* @__PURE__ */ checker(designPreviewMarks);
