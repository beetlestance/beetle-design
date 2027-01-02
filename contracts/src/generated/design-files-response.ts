// Generated from contracts/schemas/design-files-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designFilesResponse } from './design-files-response.validator.js';

export const designFilesResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-files-response.schema.json",
  "title": "DesignFilesResponse",
  "description": "Every file of one version of a design, as UTF-8 text, sorted by path. A version never changes, so a reader may keep it.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "files"
  ],
  "properties": {
    "version": {
      "$ref": "#/$defs/version"
    },
    "reused": {
      "description": "With since only, target files available by hash in the requested base. Combined with files these form the complete target manifest.",
      "type": "array",
      "maxItems": 10000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "path",
          "sha256"
        ],
        "properties": {
          "path": {
            "type": "string",
            "pattern": "^(design\\.json|tokens\\.json|flows\\.json|interactions\\.json|content\\.schema\\.json|fixtures/[a-z0-9][a-z0-9-]{0,39}\\.json|styles/[a-z0-9][a-z0-9-]{0,39}\\.css|components/([a-z0-9][a-z0-9-]{0,39}/)?[a-z0-9][a-z0-9-]{0,39}\\.html|patterns/[a-z0-9][a-z0-9-]{0,39}\\.html|layouts/[a-z0-9][a-z0-9-]{0,39}\\.html|locales/[a-z]{2,3}(-[a-z0-9]{2,8})?/[a-z0-9][a-z0-9-]{0,39}\\.json|assets/[a-z0-9][a-z0-9-]{0,39}\\.(svg|webp|png)|screens/[a-z0-9][a-z0-9-]{0,39}/(index\\.html|states\\.json|interactions\\.json|(views|dialogs|components)/[a-z0-9][a-z0-9-]{0,39}\\.html|data/[a-z0-9][a-z0-9-]{0,39}\\.json))$"
          },
          "sha256": {
            "type": "string",
            "pattern": "^[0-9a-f]{64}$"
          }
        }
      }
    },
    "files": {
      "type": "array",
      "maxItems": 10000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "path",
          "sha256",
          "text"
        ],
        "properties": {
          "path": {
            "type": "string",
            "pattern": "^(design\\.json|tokens\\.json|flows\\.json|interactions\\.json|content\\.schema\\.json|fixtures/[a-z0-9][a-z0-9-]{0,39}\\.json|styles/[a-z0-9][a-z0-9-]{0,39}\\.css|components/([a-z0-9][a-z0-9-]{0,39}/)?[a-z0-9][a-z0-9-]{0,39}\\.html|patterns/[a-z0-9][a-z0-9-]{0,39}\\.html|layouts/[a-z0-9][a-z0-9-]{0,39}\\.html|locales/[a-z]{2,3}(-[a-z0-9]{2,8})?/[a-z0-9][a-z0-9-]{0,39}\\.json|assets/[a-z0-9][a-z0-9-]{0,39}\\.(svg|webp|png)|screens/[a-z0-9][a-z0-9-]{0,39}/(index\\.html|states\\.json|interactions\\.json|(views|dialogs|components)/[a-z0-9][a-z0-9-]{0,39}\\.html|data/[a-z0-9][a-z0-9-]{0,39}\\.json))$"
          },
          "sha256": {
            "type": "string",
            "pattern": "^[0-9a-f]{64}$"
          },
          "text": {
            "type": "string",
            "maxLength": 1048576
          }
        }
      }
    }
  },
  "$defs": {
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
    }
  }
} as const;

export type DesignFilesResponse = FromSchema<typeof designFilesResponseSchema>;

export const checkDesignFilesResponse: Check<DesignFilesResponse> = /* @__PURE__ */ checker(designFilesResponse);
