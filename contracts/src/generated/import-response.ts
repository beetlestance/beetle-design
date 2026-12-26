// Generated from contracts/schemas/import-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { importResponse } from './import-response.validator.js';

export const importResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/import-response.schema.json",
  "title": "ImportResponse",
  "description": "What POST /api/v1/imports/{format} made of the archive. A dry run (200) has no upload; with keep=true it has staged, to publish once with POST /api/v1/imports/staged/{staged.id} before staged.expiresAt. Otherwise (202, also from the staged publish) poll GET /api/v1/uploads/{upload.id} for the published revision or the refusal.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "dryRun",
    "archive",
    "bundle",
    "notes"
  ],
  "properties": {
    "dryRun": {
      "type": "boolean"
    },
    "upload": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "state"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[0-9a-f]{32}$"
        },
        "state": {
          "enum": [
            "open",
            "checking",
            "sealed",
            "refused"
          ]
        }
      }
    },
    "archive": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "size",
        "sha256"
      ],
      "properties": {
        "size": {
          "type": "integer",
          "minimum": 0
        },
        "sha256": {
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        }
      }
    },
    "bundle": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "product",
        "cases",
        "shots",
        "boards",
        "files",
        "bytes"
      ],
      "properties": {
        "product": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "revision"
          ],
          "properties": {
            "name": {
              "type": "string",
              "minLength": 1,
              "maxLength": 120
            },
            "revision": {
              "type": "string",
              "minLength": 1,
              "maxLength": 120
            }
          }
        },
        "cases": {
          "type": "integer",
          "minimum": 0
        },
        "shots": {
          "type": "integer",
          "minimum": 0
        },
        "boards": {
          "type": "integer",
          "minimum": 0
        },
        "files": {
          "type": "integer",
          "minimum": 1
        },
        "bytes": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "notes": {
      "type": "array",
      "maxItems": 50,
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 2000
      }
    },
    "staged": {
      "description": "A dry run kept with keep=true: single use, owner only, for 15 minutes.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "expiresAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[0-9a-f]{32}$"
        },
        "expiresAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    }
  }
} as const;

export type ImportResponse = FromSchema<typeof importResponseSchema>;

export const checkImportResponse: Check<ImportResponse> = /* @__PURE__ */ checker(importResponse);
