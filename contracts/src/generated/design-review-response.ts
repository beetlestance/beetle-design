// Generated from contracts/schemas/design-review-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designReviewResponse } from './validators.js';

export const designReviewResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-review-response.schema.json",
  "title": "DesignReviewResponse",
  "description": "A design’s comments (oldest first) and decisions, with each actor they name as a display name and kind. Never an email.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "comments",
    "decisions",
    "people"
  ],
  "properties": {
    "comments": {
      "type": "array",
      "maxItems": 50000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "screen",
          "state",
          "version",
          "element",
          "look",
          "text",
          "status",
          "at",
          "by"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^c[0-9a-f]{12}$"
          },
          "screen": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "state": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "version": {
            "type": "string",
            "pattern": "^[0-9a-f]{32}$"
          },
          "element": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "file",
              "id",
              "fx",
              "fy"
            ],
            "properties": {
              "file": {
                "type": "string",
                "pattern": "^(screens|components)/[a-z0-9][a-z0-9-]{0,39}\\.html$"
              },
              "id": {
                "type": "string",
                "pattern": "^[A-Za-z0-9_-]{1,32}$"
              },
              "fx": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "fy": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              }
            }
          },
          "look": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "skin",
              "viewport",
              "profile"
            ],
            "properties": {
              "skin": {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
              },
              "viewport": {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
              },
              "profile": {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
              }
            }
          },
          "text": {
            "type": "string",
            "minLength": 1,
            "maxLength": 4000
          },
          "status": {
            "enum": [
              "open",
              "fixed",
              "resolved",
              "reopened"
            ]
          },
          "at": {
            "type": "string",
            "format": "date-time"
          },
          "by": {
            "type": "string",
            "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
          },
          "resolution": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "note",
              "version",
              "at",
              "by"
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
              "at": {
                "type": "string",
                "format": "date-time"
              },
              "by": {
                "type": "string",
                "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
              }
            }
          },
          "resolvedAt": {
            "type": "string",
            "format": "date-time"
          },
          "resolvedBy": {
            "type": "string",
            "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
          }
        }
      }
    },
    "decisions": {
      "type": "array",
      "maxItems": 200000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "screen",
          "decision",
          "version",
          "decidedAt",
          "decidedBy"
        ],
        "properties": {
          "screen": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "decision": {
            "enum": [
              "approved",
              "changes"
            ]
          },
          "version": {
            "type": "string",
            "pattern": "^[0-9a-f]{32}$"
          },
          "comment": {
            "type": "string",
            "pattern": "^c[0-9a-f]{12}$"
          },
          "decidedAt": {
            "type": "string",
            "format": "date-time"
          },
          "decidedBy": {
            "type": "string",
            "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
          }
        }
      }
    },
    "people": {
      "type": "object",
      "maxProperties": 10000,
      "propertyNames": {
        "type": "string",
        "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
      },
      "additionalProperties": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "name",
          "kind"
        ],
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120
          },
          "kind": {
            "enum": [
              "owner",
              "member",
              "local",
              "agent",
              "former"
            ]
          }
        }
      }
    }
  }
} as const;

export type DesignReviewResponse = FromSchema<typeof designReviewResponseSchema>;

export const checkDesignReviewResponse: Check<DesignReviewResponse> = checker(designReviewResponse);
