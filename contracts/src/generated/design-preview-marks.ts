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
            "$ref": "#/$defs/length"
          },
          "y": {
            "$ref": "#/$defs/length"
          },
          "w": {
            "$ref": "#/$defs/length"
          },
          "h": {
            "$ref": "#/$defs/length"
          },
          "seen": {
            "description": "What can be seen, when what holds the element cuts some off; of no size when nothing is.",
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
                "$ref": "#/$defs/length"
              },
              "y": {
                "$ref": "#/$defs/length"
              },
              "w": {
                "$ref": "#/$defs/length"
              },
              "h": {
                "$ref": "#/$defs/length"
              }
            }
          }
        }
      }
    },
    "scrolled": {
      "type": "boolean"
    }
  },
  "$defs": {
    "length": {
      "type": "number",
      "minimum": -10000000,
      "maximum": 10000000
    }
  }
} as const;

export type DesignPreviewMarks = FromSchema<typeof designPreviewMarksSchema>;

export const checkDesignPreviewMarks: Check<DesignPreviewMarks> = /* @__PURE__ */ checker(designPreviewMarks);
