// Generated from contracts/schemas/design-search-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designSearchResponse } from './design-search-response.validator.js';

export const designSearchResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-search-response.schema.json",
  "title": "DesignSearchResponse",
  "description": "Lines of a version that contain the text asked for (case ignored), with the element on the line when there is one.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "matches",
    "truncated"
  ],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "truncated": {
      "type": "boolean"
    },
    "matches": {
      "type": "array",
      "maxItems": 100,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "file",
          "line",
          "text"
        ],
        "properties": {
          "file": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          },
          "line": {
            "type": "integer",
            "minimum": 1
          },
          "id": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,32}$",
            "description": "An element's data-id within its file."
          },
          "text": {
            "type": "string",
            "maxLength": 200
          }
        }
      }
    }
  }
} as const;

export type DesignSearchResponse = FromSchema<typeof designSearchResponseSchema>;

export const checkDesignSearchResponse: Check<DesignSearchResponse> = /* @__PURE__ */ checker(designSearchResponse);
