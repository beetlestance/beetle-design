// Generated from contracts/schemas/comment-export-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { commentExportResponse } from './comment-export-response.validator.js';

export const commentExportResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/comment-export-response.schema.json",
  "title": "CommentExportResponse",
  "description": "The comments a reviewer may export from a project while reviewing one revision of its screenshots, or one version of its design: open and reopened comments made on it (current) and on any other (earlier), each list grouped by case in the review's order, and how many fixed or resolved comments are left out. For a design, a revision is a design version and its label the version's name; a direction's label is the direction's name.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "project",
    "revision",
    "current",
    "earlier",
    "excluded",
    "people"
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
      "$ref": "#/$defs/revision"
    },
    "current": {
      "type": "array",
      "maxItems": 50000,
      "items": {
        "$ref": "#/$defs/item"
      }
    },
    "earlier": {
      "type": "array",
      "maxItems": 50000,
      "items": {
        "$ref": "#/$defs/item"
      }
    },
    "excluded": {
      "description": "Fixed and resolved comments, which are never exported.",
      "type": "integer",
      "minimum": 0
    },
    "people": {
      "description": "Each author of a listed comment or of a step of its history, by actor, as a display name and kind; never an email.",
      "type": "object",
      "maxProperties": 10000,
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
  },
  "$defs": {
    "id": {
      "type": "string",
      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$"
    },
    "revision": {
      "description": "A revision by installation id and label. A removed revision has no label of its own: its id's first 8 characters stand in.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "label"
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
        }
      }
    },
    "item": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "ref",
        "case",
        "revision",
        "skin",
        "viewport",
        "status",
        "by",
        "text",
        "removedRevision",
        "missingCapture",
        "plainText"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/id"
        },
        "ref": {
          "description": "The stable export reference: BD- and the first 10 hex digits of the SHA-256 of the comment id.",
          "type": "string",
          "pattern": "^BD-[0-9a-f]{10}$"
        },
        "case": {
          "description": "What the comments are grouped by. A screenshot's case id; in a design, screen.state, component:<name> or stylesheet:<page>.",
          "$ref": "#/$defs/id"
        },
        "shot": {
          "description": "The screenshot, for a screenshot's comment only.",
          "$ref": "#/$defs/id"
        },
        "at": {
          "description": "For a design's comment only: the screen, state and look it was made on, as ids.",
          "type": "object",
          "additionalProperties": false,
          "required": [
            "screen",
            "state",
            "skin",
            "viewport",
            "profile"
          ],
          "properties": {
            "screen": {
              "$ref": "#/$defs/id"
            },
            "state": {
              "$ref": "#/$defs/id"
            },
            "skin": {
              "$ref": "#/$defs/id"
            },
            "viewport": {
              "$ref": "#/$defs/id"
            },
            "profile": {
              "$ref": "#/$defs/id"
            }
          }
        },
        "revision": {
          "$ref": "#/$defs/revision"
        },
        "skin": {
          "description": "The shot's skin label, from the revision it was made on (else the one under review); null when neither has the shot. In a design, the theme's label in the version under review, else its id.",
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "minLength": 1,
              "maxLength": 120
            }
          ]
        },
        "viewport": {
          "description": "The shot's viewport label, found as the skin's is.",
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "minLength": 1,
              "maxLength": 120
            }
          ]
        },
        "pin": {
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
        "status": {
          "enum": [
            "open",
            "reopened"
          ]
        },
        "by": {
          "description": "The comment's author as an actor; people names it. admin when the stored comment names none.",
          "type": "string",
          "minLength": 1,
          "maxLength": 60
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 4000
        },
        "removedRevision": {
          "description": "The revision the comment was made on is no longer in the project: the comment is exported without a link.",
          "type": "boolean"
        },
        "missingCapture": {
          "description": "The comment's shot is not in the revision it was made on: the link opens the case without it.",
          "type": "boolean"
        },
        "history": {
          "description": "What was done with the comment since it was made, oldest first; left out when nothing was.",
          "type": "array",
          "maxItems": 200,
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "kind"
            ],
            "properties": {
              "kind": {
                "enum": [
                  "fixed",
                  "reopened",
                  "replied",
                  "resolved"
                ]
              },
              "by": {
                "type": "string",
                "minLength": 1,
                "maxLength": 60
              },
              "text": {
                "type": "string",
                "minLength": 1,
                "maxLength": 4000
              }
            }
          }
        },
        "plainText": {
          "description": "The text has a mention, link, issue number or image, which the report keeps as plain text.",
          "type": "boolean"
        }
      }
    }
  }
} as const;

export type CommentExportResponse = FromSchema<typeof commentExportResponseSchema>;

export const checkCommentExportResponse: Check<CommentExportResponse> = /* @__PURE__ */ checker(commentExportResponse);
