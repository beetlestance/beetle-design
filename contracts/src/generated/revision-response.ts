// Generated from contracts/schemas/revision-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { revisionResponse } from './revision-response.validator.js';

export const revisionResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/revision-response.schema.json",
  "title": "RevisionResponse",
  "description": "One published revision: its manifest as checked at seal, bundle paths to SHA-256, and each image's size and thumbnail.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "project",
    "revision",
    "manifest",
    "files",
    "images"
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
        },
        "cleared": {
          "type": "string",
          "format": "date-time",
          "description": "When its pictures were cleared (which screenshots are kept); absent while it has them."
        },
        "design": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "id",
            "name"
          ],
          "properties": {
            "id": {
              "type": "string",
              "pattern": "^[0-9a-f]{32}$"
            },
            "name": {
              "type": "string",
              "pattern": "^v[1-9][0-9]{0,5}$"
            }
          },
          "description": "The version of the project's design it was built from, when its upload named one."
        }
      }
    },
    "manifest": {
      "type": "object",
      "description": "Validate with checkBundleManifest; it passed that check at seal."
    },
    "files": {
      "type": "object",
      "propertyNames": {
        "minLength": 1,
        "maxLength": 1024
      },
      "additionalProperties": {
        "type": "string",
        "pattern": "^[0-9a-f]{64}$"
      }
    },
    "images": {
      "type": "object",
      "propertyNames": {
        "pattern": "^[0-9a-f]{64}$"
      },
      "additionalProperties": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "width",
          "height",
          "thumbnail"
        ],
        "properties": {
          "width": {
            "type": "integer",
            "minimum": 1,
            "maximum": 16384
          },
          "height": {
            "type": "integer",
            "minimum": 1,
            "maximum": 16384
          },
          "thumbnail": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "sha256",
              "width",
              "height"
            ],
            "properties": {
              "sha256": {
                "type": "string",
                "pattern": "^[0-9a-f]{64}$"
              },
              "width": {
                "type": "integer",
                "minimum": 1,
                "maximum": 16384
              },
              "height": {
                "type": "integer",
                "minimum": 1,
                "maximum": 16384
              }
            }
          }
        }
      }
    }
  }
} as const;

export type RevisionResponse = FromSchema<typeof revisionResponseSchema>;

export const checkRevisionResponse: Check<RevisionResponse> = /* @__PURE__ */ checker(revisionResponse);
