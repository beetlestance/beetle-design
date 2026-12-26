// Generated from contracts/schemas/revision-list-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { revisionListResponse } from './revision-list-response.validator.js';

export const revisionListResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/revision-list-response.schema.json",
  "title": "RevisionListResponse",
  "description": "One page of a project's revisions, newest first by arrival time, then id. `next` is the cursor for the following page, or null on the last.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "project",
    "revisions",
    "total",
    "next"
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
    "revisions": {
      "type": "array",
      "maxItems": 200,
      "items": {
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
            "pattern": "^[0-9a-f]{32}$"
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
              "shots"
            ],
            "properties": {
              "cases": {
                "type": "integer",
                "minimum": 0
              },
              "shots": {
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
      }
    },
    "total": {
      "type": "integer",
      "minimum": 0,
      "description": "Every revision of the project."
    },
    "next": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "pattern": "^[0-9a-f]{32}$"
        }
      ]
    }
  }
} as const;

export type RevisionListResponse = FromSchema<typeof revisionListResponseSchema>;

export const checkRevisionListResponse: Check<RevisionListResponse> = /* @__PURE__ */ checker(revisionListResponse);
