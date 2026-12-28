// Generated from contracts/schemas/design-app-files-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designAppFilesResponse } from './design-app-files-response.validator.js';

export const designAppFilesResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-app-files-response.schema.json",
  "title": "DesignAppFilesResponse",
  "description": "The files an app takes from a named version, and which named version each checksum sent is from.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "format",
    "files",
    "known"
  ],
  "properties": {
    "version": {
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
          "pattern": "^v[1-9][0-9]*$"
        }
      }
    },
    "format": {
      "type": "integer",
      "minimum": 1,
      "description": "The format the files are written in."
    },
    "files": {
      "type": "array",
      "maxItems": 2000,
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
            "maxLength": 100
          },
          "sha256": {
            "type": "string",
            "pattern": "^[0-9a-f]{64}$"
          },
          "text": {
            "type": "string"
          }
        }
      }
    },
    "known": {
      "type": "array",
      "maxItems": 2000,
      "description": "Of the checksums sent, those a named version has. One that is not listed is from none.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "path",
          "sha256",
          "from",
          "format"
        ],
        "properties": {
          "path": {
            "type": "string",
            "maxLength": 100
          },
          "sha256": {
            "type": "string",
            "pattern": "^[0-9a-f]{64}$"
          },
          "from": {
            "type": "string",
            "description": "The newest named version with these bytes."
          },
          "changedIn": {
            "type": "string",
            "description": "The named version after `from`, which has other bytes or no such file."
          },
          "format": {
            "type": "integer",
            "minimum": 1
          }
        }
      }
    }
  }
} as const;

export type DesignAppFilesResponse = FromSchema<typeof designAppFilesResponseSchema>;

export const checkDesignAppFilesResponse: Check<DesignAppFilesResponse> = /* @__PURE__ */ checker(designAppFilesResponse);
