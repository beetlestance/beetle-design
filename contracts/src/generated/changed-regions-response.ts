// Generated from contracts/schemas/changed-regions-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { changedRegionsResponse } from './changed-regions-response.validator.js';

export const changedRegionsResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/changed-regions-response.schema.json",
  "title": "ChangedRegionsResponse",
  "description": "Where two images of one project differ. Regions are in After's pixels with the images aligned at the top left; onlyAfter is in After's pixels and onlyBefore in Before's. visible and mostDiffers are null when the pair was refused.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "before",
    "after",
    "outcome",
    "reason",
    "visible",
    "mostDiffers",
    "regions",
    "onlyBefore",
    "onlyAfter"
  ],
  "properties": {
    "before": {
      "type": "string",
      "pattern": "^[0-9a-f]{64}$"
    },
    "after": {
      "type": "string",
      "pattern": "^[0-9a-f]{64}$"
    },
    "outcome": {
      "enum": [
        "same-bytes",
        "compared",
        "refused"
      ]
    },
    "reason": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "code",
            "message"
          ],
          "properties": {
            "code": {
              "enum": [
                "too_large",
                "undecodable",
                "timeout"
              ]
            },
            "message": {
              "type": "string",
              "minLength": 1,
              "maxLength": 300
            }
          }
        }
      ]
    },
    "visible": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "boolean"
        }
      ]
    },
    "mostDiffers": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "boolean"
        }
      ]
    },
    "regions": {
      "type": "array",
      "maxItems": 20,
      "items": {
        "$ref": "#/$defs/box"
      }
    },
    "onlyBefore": {
      "type": "array",
      "maxItems": 2,
      "items": {
        "$ref": "#/$defs/box"
      }
    },
    "onlyAfter": {
      "type": "array",
      "maxItems": 2,
      "items": {
        "$ref": "#/$defs/box"
      }
    }
  },
  "$defs": {
    "box": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "x",
        "y",
        "width",
        "height"
      ],
      "properties": {
        "x": {
          "type": "integer",
          "minimum": 0,
          "maximum": 16383
        },
        "y": {
          "type": "integer",
          "minimum": 0,
          "maximum": 16383
        },
        "width": {
          "type": "integer",
          "minimum": 1,
          "maximum": 16384
        },
        "height": {
          "type": "integer",
          "minimum": 1,
          "maximum": 16384
        }
      }
    }
  }
} as const;

export type ChangedRegionsResponse = FromSchema<typeof changedRegionsResponseSchema>;

export const checkChangedRegionsResponse: Check<ChangedRegionsResponse> = /* @__PURE__ */ checker(changedRegionsResponse);
