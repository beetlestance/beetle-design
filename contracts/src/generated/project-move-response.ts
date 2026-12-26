// Generated from contracts/schemas/project-move-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { projectMoveResponse } from './project-move-response.validator.js';

export const projectMoveResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/project-move-response.schema.json",
  "title": "ProjectMoveResponse",
  "description": "Who a move would change, the Owner and installation Admins (who keep access) left out. Roles on the single project are dropped by a move.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "from",
    "to",
    "gain",
    "change",
    "lose",
    "needsOwner"
  ],
  "properties": {
    "from": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[A-Za-z0-9_-]{1,64}$"
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        }
      }
    },
    "to": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[A-Za-z0-9_-]{1,64}$"
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        }
      }
    },
    "gain": {
      "type": "array",
      "maxItems": 20000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "role"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^user:[0-9a-f]{16}$"
          },
          "name": {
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
          "role": {
            "enum": [
              "admin",
              "reviewer",
              "viewer"
            ]
          }
        }
      }
    },
    "change": {
      "type": "array",
      "maxItems": 20000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "from",
          "to"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^user:[0-9a-f]{16}$"
          },
          "name": {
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
          "from": {
            "enum": [
              "admin",
              "reviewer",
              "viewer"
            ]
          },
          "to": {
            "enum": [
              "admin",
              "reviewer",
              "viewer"
            ]
          }
        }
      }
    },
    "lose": {
      "type": "array",
      "maxItems": 20000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "role",
          "projectOnly"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^user:[0-9a-f]{16}$"
          },
          "name": {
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
          "role": {
            "enum": [
              "admin",
              "reviewer",
              "viewer"
            ]
          },
          "projectOnly": {
            "type": "boolean",
            "description": "The role was on this project alone."
          }
        }
      }
    },
    "needsOwner": {
      "description": "People other than the caller who are Admin of this project alone, listed when the caller is not the Owner: the move is then refused with owner_only, as only the Owner removes Admin. Empty when the caller may move.",
      "type": "array",
      "maxItems": 20000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^user:[0-9a-f]{16}$"
          },
          "name": {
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
          }
        }
      }
    }
  }
} as const;

export type ProjectMoveResponse = FromSchema<typeof projectMoveResponseSchema>;

export const checkProjectMoveResponse: Check<ProjectMoveResponse> = /* @__PURE__ */ checker(projectMoveResponse);
