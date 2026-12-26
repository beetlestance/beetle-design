// Generated from contracts/schemas/design-operations-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designOperationsResponse } from './design-operations-response.validator.js';

export const designOperationsResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-operations-response.schema.json",
  "title": "DesignOperationsResponse",
  "description": "The checkpoint the operations made, and the ids given to elements they inserted. Files are never echoed back.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "inserted"
  ],
  "properties": {
    "version": {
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
    },
    "inserted": {
      "type": "array",
      "maxItems": 2000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "operation",
          "file",
          "id"
        ],
        "properties": {
          "operation": {
            "type": "integer",
            "minimum": 0
          },
          "file": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          },
          "id": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,32}$",
            "description": "An element's data-id within its file."
          }
        }
      }
    }
  }
} as const;

export type DesignOperationsResponse = FromSchema<typeof designOperationsResponseSchema>;

export const checkDesignOperationsResponse: Check<DesignOperationsResponse> = /* @__PURE__ */ checker(designOperationsResponse);
