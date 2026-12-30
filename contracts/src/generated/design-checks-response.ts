// Generated from contracts/schemas/design-checks-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designChecksResponse } from './design-checks-response.validator.js';

export const designChecksResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-checks-response.schema.json",
  "title": "DesignChecksResponse",
  "description": "What Checks lists for a version, the worst first, from the version's files and the results already kept: nothing is drawn for this answer. Where unchecked.states is over 0 the list is incomplete.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "summary",
    "states",
    "components",
    "problems",
    "dropped",
    "unchecked",
    "untried"
  ],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "summary": {
      "type": "string",
      "maxLength": 200,
      "description": "The page's heading, such as 4 problems in 5 states."
    },
    "states": {
      "type": "integer",
      "minimum": 0,
      "description": "States the version has."
    },
    "components": {
      "type": "integer",
      "minimum": 0,
      "description": "Components nothing uses."
    },
    "problems": {
      "type": "array",
      "maxItems": 5000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "severity",
          "kind",
          "title",
          "where",
          "places"
        ],
        "properties": {
          "severity": {
            "enum": [
              "broken",
              "error",
              "warning"
            ]
          },
          "kind": {
            "type": "string",
            "maxLength": 40,
            "description": "What found it, such as Accessibility or Break UI."
          },
          "title": {
            "type": "string",
            "maxLength": 1000
          },
          "where": {
            "type": "string",
            "maxLength": 1000,
            "description": "Its screen, states and places, in the page's words."
          },
          "places": {
            "type": "integer",
            "minimum": 0,
            "description": "Places the page offers to look at it in."
          },
          "screen": {
            "type": "string",
            "maxLength": 40,
            "description": "Left out for what is on no screen."
          },
          "address": {
            "type": "object",
            "description": "An element by file and id, or a file and line.",
            "additionalProperties": false,
            "required": [
              "file"
            ],
            "properties": {
              "file": {
                "type": "string",
                "maxLength": 200
              },
              "id": {
                "type": "string",
                "maxLength": 300
              },
              "line": {
                "type": "integer",
                "minimum": 1
              }
            }
          }
        }
      }
    },
    "dropped": {
      "type": "integer",
      "minimum": 0,
      "description": "Problems beyond the 5000 listed."
    },
    "unchecked": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "states",
        "screens"
      ],
      "description": "States, and their screens, with no kept result yet. Opening Checks in a browser finishes them.",
      "properties": {
        "states": {
          "type": "integer",
          "minimum": 0
        },
        "screens": {
          "type": "array",
          "maxItems": 500,
          "items": {
            "type": "string",
            "maxLength": 40
          }
        },
        "components": {
          "type": "array",
          "maxItems": 2000,
          "items": {
            "type": "string",
            "maxLength": 40
          },
          "description": "Components with a sample whose own page is not checked yet."
        }
      }
    },
    "untried": {
      "type": "array",
      "maxItems": 500,
      "description": "Screens with content Break UI could try and has not; its findings on them are not known.",
      "items": {
        "type": "string",
        "maxLength": 40
      }
    }
  }
} as const;

export type DesignChecksResponse = FromSchema<typeof designChecksResponseSchema>;

export const checkDesignChecksResponse: Check<DesignChecksResponse> = /* @__PURE__ */ checker(designChecksResponse);
