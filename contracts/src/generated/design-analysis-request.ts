// Generated from contracts/schemas/design-analysis-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designAnalysisRequest } from './design-analysis-request.validator.js';

export const designAnalysisRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-analysis-request.schema.json",
  "title": "DesignAnalysisRequest",
  "description": "Select a saved screen for worker analysis.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "kind",
    "screen"
  ],
  "properties": {
    "screen": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "state": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "profile": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "skin": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "viewport": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "kind": {
      "type": "string",
      "enum": [
        "check",
        "coverage",
        "break",
        "board"
      ]
    },
    "largestText": {
      "description": "Break UI: the project's largest text, when it is not 200.",
      "enum": [
        100,
        130,
        150
      ]
    },
    "colourOnly": {
      "type": "boolean"
    },
    "fixture": {
      "type": "object",
      "additionalProperties": true
    },
    "conditions": {
      "type": "array",
      "maxItems": 2,
      "items": {
        "type": "string",
        "enum": [
          "text130",
          "text150",
          "text200",
          "rtl"
        ]
      }
    },
    "width": {
      "type": "integer",
      "minimum": 1,
      "maximum": 8000
    },
    "height": {
      "type": "integer",
      "minimum": 1,
      "maximum": 8000
    }
  }
} as const;

export type DesignAnalysisRequest = FromSchema<typeof designAnalysisRequestSchema>;

export const checkDesignAnalysisRequest: Check<DesignAnalysisRequest> = /* @__PURE__ */ checker(designAnalysisRequest);
