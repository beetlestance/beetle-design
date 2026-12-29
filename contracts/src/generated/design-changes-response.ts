// Generated from contracts/schemas/design-changes-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designChangesResponse } from './design-changes-response.validator.js';

export const designChangesResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-changes-response.schema.json",
  "title": "DesignChangesResponse",
  "description": "What one version changed against another: files, and elements by id (an element changed when its tag, attributes, own text or its children's order changed).",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "from",
    "to",
    "files",
    "elements"
  ],
  "properties": {
    "from": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "to": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "files": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "added",
        "removed",
        "changed"
      ],
      "properties": {
        "added": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          }
        },
        "removed": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          }
        },
        "changed": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          }
        }
      }
    },
    "elements": {
      "type": "array",
      "maxItems": 5000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "file",
          "id",
          "change"
        ],
        "properties": {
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
          },
          "change": {
            "type": "string",
            "enum": [
              "added",
              "removed",
              "changed"
            ]
          }
        }
      }
    },
    "flows": {
      "type": "array",
      "maxItems": 100,
      "description": "The flows whose path differs, also one that still ends in the same place. Each path is its places, screen.state, up to where it stops.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "before",
          "after"
        ],
        "properties": {
          "id": {
            "type": "string",
            "maxLength": 40
          },
          "name": {
            "type": "string",
            "maxLength": 200
          },
          "before": {
            "type": "array",
            "maxItems": 200,
            "items": {
              "type": "string",
              "maxLength": 81
            }
          },
          "after": {
            "type": "array",
            "maxItems": 200,
            "items": {
              "type": "string",
              "maxLength": 81
            }
          }
        }
      }
    }
  }
} as const;

export type DesignChangesResponse = FromSchema<typeof designChangesResponseSchema>;

export const checkDesignChangesResponse: Check<DesignChangesResponse> = /* @__PURE__ */ checker(designChangesResponse);
