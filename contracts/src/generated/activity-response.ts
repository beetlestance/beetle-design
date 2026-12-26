// Generated from contracts/schemas/activity-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { activityResponse } from './activity-response.validator.js';

export const activityResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/activity-response.schema.json",
  "title": "ActivityResponse",
  "description": "Uploads that have not become revisions, newest first: open, checking, or refused with the reason. At most 50 are listed; total counts them all.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "uploads",
    "total"
  ],
  "properties": {
    "uploads": {
      "type": "array",
      "maxItems": 50,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "state",
          "createdAt",
          "project",
          "product",
          "files",
          "bytes",
          "organisation"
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
              "refused"
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "project": {
            "description": "The project id the client asked for, or null.",
            "type": [
              "string",
              "null"
            ],
            "minLength": 1,
            "maxLength": 200
          },
          "product": {
            "description": "The manifest's product name and revision, once the manifest was read at seal; null before or if it could not be read.",
            "oneOf": [
              {
                "type": "null"
              },
              {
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
              }
            ]
          },
          "files": {
            "$ref": "#/$defs/progress",
            "description": "Files the installation holds, of those declared."
          },
          "bytes": {
            "$ref": "#/$defs/progress",
            "description": "Bytes of those files, of the bytes declared."
          },
          "images": {
            "$ref": "#/$defs/checked"
          },
          "reason": {
            "description": "Why a refused upload was refused, or why checking stopped for an open one.",
            "type": "string",
            "minLength": 1,
            "maxLength": 2000
          },
          "organisation": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "pattern": "^[A-Za-z0-9_-]{1,64}$"
              }
            ],
            "description": "The organisation of the upload's project, or the one a new project goes into; null when not known."
          }
        }
      }
    },
    "total": {
      "type": "integer",
      "minimum": 0
    }
  },
  "$defs": {
    "progress": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "received",
        "total"
      ],
      "properties": {
        "received": {
          "type": "integer",
          "minimum": 0
        },
        "total": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "checked": {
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
    }
  }
} as const;

export type ActivityResponse = FromSchema<typeof activityResponseSchema>;

export const checkActivityResponse: Check<ActivityResponse> = /* @__PURE__ */ checker(activityResponse);
