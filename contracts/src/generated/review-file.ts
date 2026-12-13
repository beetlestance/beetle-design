// Generated from contracts/schemas/review-file.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { reviewFile } from './validators.js';

export const reviewFileSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/review-file.schema.json",
  "title": "ReviewFile",
  "description": "review.json: a project's review decisions and comments, keyed by case id. Fields set by the installation (at, by, decidedAt, decidedBy) may be left out when writing; the installation fills them for every new or changed item.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "product",
    "cases"
  ],
  "properties": {
    "version": {
      "const": 1
    },
    "product": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "cases": {
      "type": "object",
      "maxProperties": 20000,
      "propertyNames": {
        "$ref": "#/$defs/id"
      },
      "additionalProperties": {
        "$ref": "#/$defs/case"
      }
    }
  },
  "$defs": {
    "id": {
      "type": "string",
      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$"
    },
    "revision": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "actor": {
      "description": "Who made the change: admin for a browser session, token:push for the push token. Set by the installation.",
      "type": "string",
      "pattern": "^(admin|token:[a-z0-9-]{1,40})$"
    },
    "at": {
      "description": "Set by the installation.",
      "type": "string",
      "format": "date-time"
    },
    "case": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "comments"
      ],
      "properties": {
        "decision": {
          "enum": [
            "approved",
            "changes"
          ]
        },
        "decidedAt": {
          "$ref": "#/$defs/at"
        },
        "decidedBy": {
          "$ref": "#/$defs/actor"
        },
        "comments": {
          "type": "array",
          "maxItems": 50000,
          "items": {
            "$ref": "#/$defs/comment"
          }
        }
      }
    },
    "comment": {
      "description": "Exactly what the reviewer saw (revision, shot, sha256) and said. fixed and resolved need a resolution; open has none.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "revision",
        "shot",
        "sha256",
        "text",
        "status"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/id"
        },
        "at": {
          "$ref": "#/$defs/at"
        },
        "by": {
          "$ref": "#/$defs/actor"
        },
        "revision": {
          "$ref": "#/$defs/revision"
        },
        "shot": {
          "$ref": "#/$defs/id"
        },
        "sha256": {
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        },
        "pin": {
          "description": "A point in screenshot pixels.",
          "type": "object",
          "additionalProperties": false,
          "required": [
            "x",
            "y"
          ],
          "properties": {
            "x": {
              "type": "integer",
              "minimum": 0,
              "maximum": 16384
            },
            "y": {
              "type": "integer",
              "minimum": 0,
              "maximum": 16384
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
        "resolution": {
          "$ref": "#/$defs/resolution"
        }
      },
      "allOf": [
        {
          "if": {
            "properties": {
              "status": {
                "enum": [
                  "fixed",
                  "resolved"
                ]
              }
            }
          },
          "then": {
            "properties": {
              "resolution": true
            },
            "required": [
              "resolution"
            ]
          }
        },
        {
          "if": {
            "properties": {
              "status": {
                "const": "open"
              }
            }
          },
          "then": {
            "properties": {
              "resolution": false
            }
          }
        }
      ]
    },
    "resolution": {
      "description": "Set by the agent: the revision with the fix and a one-line note.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "revision",
        "note"
      ],
      "properties": {
        "revision": {
          "$ref": "#/$defs/revision"
        },
        "note": {
          "type": "string",
          "minLength": 1,
          "maxLength": 500,
          "pattern": "^[^\\r\\n]*$"
        },
        "at": {
          "$ref": "#/$defs/at"
        },
        "by": {
          "$ref": "#/$defs/actor"
        }
      }
    }
  }
} as const;

export type ReviewFile = FromSchema<typeof reviewFileSchema>;

export const checkReviewFile: Check<ReviewFile> = checker(reviewFile);
