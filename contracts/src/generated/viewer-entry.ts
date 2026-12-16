// Generated from contracts/schemas/viewer-entry.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { viewerEntry } from './validators.js';

export const viewerEntrySchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/viewer-entry.schema.json",
  "title": "ViewerEntry",
  "description": "One entry of the owner's allow-list: an exact email or a domain, who signed in through it and the browsers signed in now. For the owner only.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "id",
    "kind",
    "value",
    "createdAt",
    "people",
    "sessions",
    "sessionsEnding"
  ],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$"
    },
    "kind": {
      "enum": [
        "email",
        "domain"
      ]
    },
    "value": {
      "description": "Normalised: ASCII lower case, the domain as IDNA A-labels. An email, or a domain without its @.",
      "type": "string",
      "minLength": 1,
      "maxLength": 254
    },
    "createdAt": {
      "type": "string",
      "format": "date-time"
    },
    "people": {
      "description": "Viewers whose latest sign-in email this entry admits.",
      "type": "array",
      "maxItems": 10000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "name",
          "email",
          "signedInAt",
          "sessions"
        ],
        "properties": {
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
          "email": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "minLength": 3,
                "maxLength": 254
              }
            ]
          },
          "signedInAt": {
            "type": "string",
            "format": "date-time"
          },
          "sessions": {
            "type": "integer",
            "minimum": 0
          }
        }
      }
    },
    "sessions": {
      "description": "Live Viewer sessions this entry admits.",
      "type": "integer",
      "minimum": 0
    },
    "sessionsEnding": {
      "description": "Of those, the sessions no other entry admits: removing this entry ends them.",
      "type": "integer",
      "minimum": 0
    }
  }
} as const;

export type ViewerEntry = FromSchema<typeof viewerEntrySchema>;

export const checkViewerEntry: Check<ViewerEntry> = checker(viewerEntry);
