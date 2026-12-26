// Generated from contracts/schemas/upload-status.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { uploadStatus } from './upload-status.validator.js';

export const uploadStatusSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/upload-status.schema.json",
  "title": "UploadStatus",
  "description": "Where an upload stands. The seal answers with it; GET /api/v1/uploads/{id} polls it.",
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
    },
    "images": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "checked",
        "total"
      ],
      "properties": {
        "checked": {
          "type": "integer",
          "minimum": 0
        },
        "total": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2000
    },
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

export type UploadStatus = FromSchema<typeof uploadStatusSchema>;

export const checkUploadStatus: Check<UploadStatus> = /* @__PURE__ */ checker(uploadStatus);
