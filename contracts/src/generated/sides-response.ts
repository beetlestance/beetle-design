// Generated from contracts/schemas/sides-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sidesResponse } from './validators.js';

export const sidesResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/sides-response.schema.json",
  "title": "SidesResponse",
  "description": "Which sides a project has, its live design and its implementation's uploaded screenshots, and the pairs an Admin corrected. Everything else pairs by id.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "design",
    "implementation",
    "pairs"
  ],
  "properties": {
    "design": {
      "type": "boolean"
    },
    "implementation": {
      "type": "boolean"
    },
    "pairs": {
      "type": "array",
      "maxItems": 5000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "kind",
          "implementation",
          "design"
        ],
        "properties": {
          "kind": {
            "enum": [
              "case",
              "skin",
              "viewport"
            ]
          },
          "implementation": {
            "type": "string",
            "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$"
          },
          "design": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}(/[a-z0-9][a-z0-9-]{0,39})?$"
              }
            ],
            "description": "The design's side: screen/state for a case, else a skin or viewport id; null when it is not in the design."
          }
        }
      }
    }
  }
} as const;

export type SidesResponse = FromSchema<typeof sidesResponseSchema>;

export const checkSidesResponse: Check<SidesResponse> = checker(sidesResponse);
