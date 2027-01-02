// Generated from contracts/schemas/design-ways-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designWaysResponse } from './design-ways-response.validator.js';

export const designWaysResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-ways-response.schema.json",
  "title": "DesignWaysResponse",
  "description": "Whether a version's product can be walked: what cannot, with the file and line, where each flow goes and, for information, the states no press leads to.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "findings",
    "unreached",
    "dropped",
    "flows",
    "interactions"
  ],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "findings": {
      "type": "array",
      "maxItems": 1000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "kind",
          "path",
          "message"
        ],
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "unanswered",
              "unused",
              "flow"
            ],
            "description": "A press no interaction answers, an interaction nothing uses, or a flow that cannot be walked."
          },
          "path": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120
          },
          "line": {
            "type": "integer",
            "minimum": 1
          },
          "message": {
            "type": "string",
            "minLength": 1,
            "maxLength": 500
          },
          "screen": {
            "type": "string",
            "maxLength": 40
          },
          "states": {
            "type": "array",
            "maxItems": 1000,
            "items": {
              "type": "string",
              "maxLength": 40
            }
          },
          "flow": {
            "type": "string",
            "maxLength": 40
          }
        }
      }
    },
    "unreached": {
      "type": "array",
      "maxItems": 500,
      "description": "Information, not faults: the states no press leads to and no flow or actor starts at. Loading, error and empty states are usually among them.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "path",
          "screen",
          "state"
        ],
        "properties": {
          "path": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120
          },
          "line": {
            "type": "integer",
            "minimum": 1
          },
          "screen": {
            "type": "string",
            "maxLength": 40
          },
          "state": {
            "type": "string",
            "maxLength": 40
          }
        }
      }
    },
    "interactions": {
      "type": "array",
      "maxItems": 5000,
      "description": "The interactions a person can make: those whose control a state draws, and those that happen by themselves, each with the states of its screen it can start in, the first of the screen before the others.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "name",
          "states"
        ],
        "properties": {
          "name": {
            "type": "string",
            "maxLength": 122
          },
          "states": {
            "type": "array",
            "minItems": 1,
            "maxItems": 500,
            "items": {
              "type": "string",
              "maxLength": 40
            }
          }
        }
      }
    },
    "dropped": {
      "type": "integer",
      "minimum": 0,
      "description": "Findings and unreached states beyond the 500 listed of each."
    },
    "flows": {
      "type": "array",
      "maxItems": 50,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "path",
          "broken"
        ],
        "properties": {
          "id": {
            "type": "string",
            "maxLength": 40
          },
          "name": {
            "type": "string",
            "maxLength": 200
          },
          "path": {
            "type": "array",
            "maxItems": 200,
            "items": {
              "type": "string",
              "maxLength": 81
            },
            "description": "The places it goes through, screen.state, the start first; up to where it stops."
          },
          "broken": {
            "type": "boolean"
          }
        }
      }
    }
  }
} as const;

export type DesignWaysResponse = FromSchema<typeof designWaysResponseSchema>;

export const checkDesignWaysResponse: Check<DesignWaysResponse> = /* @__PURE__ */ checker(designWaysResponse);
