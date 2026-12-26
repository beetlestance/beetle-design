// Generated from contracts/schemas/design-picks-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designPicksResponse } from './design-picks-response.validator.js';

export const designPicksResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-picks-response.schema.json",
  "title": "DesignPicksResponse",
  "description": "The named version made from picks, and what it also changed.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "also"
  ],
  "properties": {
    "version": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "id",
            "seq",
            "name",
            "message",
            "createdAt",
            "by"
          ],
          "properties": {
            "id": {
              "type": "string",
              "pattern": "^[0-9a-f]{32}$"
            },
            "seq": {
              "type": "integer",
              "minimum": 1,
              "description": "The checkpoint number within the design, from 1."
            },
            "name": {
              "oneOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string",
                  "pattern": "^v[1-9][0-9]{0,5}$"
                }
              ],
              "description": "v1, v2, … for a named version; null for a checkpoint."
            },
            "message": {
              "oneOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 500
                }
              ]
            },
            "createdAt": {
              "type": "string",
              "format": "date-time"
            },
            "by": {
              "type": "string",
              "minLength": 1,
              "maxLength": 200,
              "description": "Who made it: installation, local, user:<id> or agent:<name>."
            }
          }
        }
      ],
      "description": "Null for a dry run."
    },
    "also": {
      "type": "array",
      "maxItems": 300,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "direction",
          "files",
          "screens"
        ],
        "properties": {
          "direction": {
            "type": "string",
            "pattern": "^[0-9a-f]{32}$"
          },
          "files": {
            "type": "array",
            "maxItems": 1200,
            "items": {
              "type": "string",
              "minLength": 1,
              "maxLength": 200
            }
          },
          "screens": {
            "type": "array",
            "maxItems": 600,
            "items": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            }
          }
        }
      },
      "description": "Per direction, the shared files that also change screens nobody picked."
    }
  }
} as const;

export type DesignPicksResponse = FromSchema<typeof designPicksResponseSchema>;

export const checkDesignPicksResponse: Check<DesignPicksResponse> = /* @__PURE__ */ checker(designPicksResponse);
