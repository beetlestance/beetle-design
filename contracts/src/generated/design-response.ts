// Generated from contracts/schemas/design-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designResponse } from './validators.js';

export const designResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-response.schema.json",
  "title": "DesignResponse",
  "description": "A design project's versions: its head (the newest checkpoint) and up to 200 versions, newest first. Versions are internal; they are never exported as a repository.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "project",
    "head",
    "versions",
    "total",
    "editing"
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
    "head": {
      "$ref": "#/$defs/version"
    },
    "versions": {
      "type": "array",
      "maxItems": 200,
      "items": {
        "$ref": "#/$defs/version"
      }
    },
    "total": {
      "type": "integer",
      "minimum": 1,
      "description": "Every version of the design."
    },
    "editing": {
      "$ref": "#/$defs/editing"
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
    },
    "lock": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "screen",
        "agent",
        "by",
        "since",
        "expiresAt"
      ],
      "properties": {
        "screen": {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
        },
        "agent": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40,
          "description": "The agent's own name, or the credential's when it gave none."
        },
        "by": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200,
          "description": "The credential that holds it: token:push, local or user:<id>."
        },
        "since": {
          "type": "string",
          "format": "date-time"
        },
        "expiresAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "editing": {
      "type": "array",
      "maxItems": 300,
      "items": {
        "$ref": "#/$defs/lock"
      },
      "description": "The screens agents are editing now."
    }
  }
} as const;

export type DesignResponse = FromSchema<typeof designResponseSchema>;

export const checkDesignResponse: Check<DesignResponse> = checker(designResponse);
