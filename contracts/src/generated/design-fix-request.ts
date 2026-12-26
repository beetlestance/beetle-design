// Generated from contracts/schemas/design-fix-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designFixRequest } from './design-fix-request.validator.js';

export const designFixRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-fix-request.schema.json",
  "title": "DesignFixRequest",
  "description": "An agent marks a comment fixed: what changed, the version that has the fix and, when it moved, where the answer is now.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "note",
    "version"
  ],
  "properties": {
    "note": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "place": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "screen",
        "state",
        "element"
      ],
      "description": "Where the answer is now, in the version named: a screen, one of its states and an element of it or of a component.",
      "properties": {
        "screen": {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
        },
        "state": {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
        },
        "element": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "file",
            "id"
          ],
          "properties": {
            "file": {
              "type": "string",
              "pattern": "^(screens|components)/[a-z0-9][a-z0-9-]{0,39}\\.html$"
            },
            "id": {
              "type": "string",
              "pattern": "^[A-Za-z0-9_-]{1,32}(/[A-Za-z0-9_-]{1,32}){0,8}$"
            }
          }
        }
      }
    }
  }
} as const;

export type DesignFixRequest = FromSchema<typeof designFixRequestSchema>;

export const checkDesignFixRequest: Check<DesignFixRequest> = /* @__PURE__ */ checker(designFixRequest);
