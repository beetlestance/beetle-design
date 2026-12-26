// Generated from contracts/schemas/design-differs-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designDiffersResponse } from './design-differs-response.validator.js';

export const designDiffersResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-differs-response.schema.json",
  "title": "DesignDiffersResponse",
  "description": "The screens of a version that may look different from another one: something they are made of changed. Each with a hash of what it is made of in both; before is null where the other version has no such screen.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "screens"
  ],
  "properties": {
    "screens": {
      "type": "array",
      "maxItems": 2000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "screen",
          "before",
          "after"
        ],
        "properties": {
          "screen": {
            "type": "string",
            "maxLength": 40
          },
          "before": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "pattern": "^[0-9a-f]{32}$"
              }
            ]
          },
          "after": {
            "type": "string",
            "pattern": "^[0-9a-f]{32}$"
          },
          "fingerprints": {
            "description": "Optional state-specific input hashes for the same place on both sides. Omitted for uncertain dependencies.",
            "type": "array",
            "maxItems": 200,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "state",
                "before",
                "after"
              ],
              "properties": {
                "state": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                },
                "before": {
                  "type": "string",
                  "pattern": "^[0-9a-f]{32}$"
                },
                "after": {
                  "type": "string",
                  "pattern": "^[0-9a-f]{32}$"
                }
              }
            }
          },
          "moved": {
            "description": "Its states that are new here and may be states gone from another place; a browser draws them to find out.",
            "type": "array",
            "maxItems": 500,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "state",
                "from"
              ],
              "properties": {
                "state": {
                  "type": "string",
                  "maxLength": 40
                },
                "from": {
                  "type": "array",
                  "maxItems": 4,
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "screen",
                      "state",
                      "before"
                    ],
                    "properties": {
                      "screen": {
                        "type": "string",
                        "maxLength": 40
                      },
                      "state": {
                        "type": "string",
                        "maxLength": 40
                      },
                      "before": {
                        "type": "string",
                        "pattern": "^[0-9a-f]{32}$"
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
} as const;

export type DesignDiffersResponse = FromSchema<typeof designDiffersResponseSchema>;

export const checkDesignDiffersResponse: Check<DesignDiffersResponse> = /* @__PURE__ */ checker(designDiffersResponse);
