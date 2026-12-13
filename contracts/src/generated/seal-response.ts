// Generated from contracts/schemas/seal-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sealResponse } from './validators.js';

export const sealResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/seal-response.schema.json",
  "title": "SealResponse",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "project",
    "revision"
  ],
  "properties": {
    "project": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        }
      }
    },
    "revision": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "label",
        "createdAt",
        "summary"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64
        },
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "summary": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "cases",
            "shots",
            "skins",
            "viewports",
            "boards",
            "scannedShots",
            "findings",
            "missingShots"
          ],
          "properties": {
            "cases": {
              "type": "integer",
              "minimum": 0
            },
            "shots": {
              "type": "integer",
              "minimum": 0
            },
            "skins": {
              "type": "integer",
              "minimum": 0
            },
            "viewports": {
              "type": "integer",
              "minimum": 0
            },
            "boards": {
              "type": "integer",
              "minimum": 0
            },
            "scannedShots": {
              "type": "integer",
              "minimum": 0
            },
            "findings": {
              "type": "integer",
              "minimum": 0
            },
            "missingShots": {
              "type": "integer",
              "minimum": 0
            }
          }
        }
      }
    }
  }
} as const;

export type SealResponse = FromSchema<typeof sealResponseSchema>;

export const checkSealResponse: Check<SealResponse> = checker(sealResponse);
