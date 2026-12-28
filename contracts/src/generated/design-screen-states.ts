// Generated from contracts/schemas/design-screen-states.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designScreenStates } from './design-screen-states.validator.js';

export const designScreenStatesSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-screen-states.schema.json",
  "title": "DesignScreenStates",
  "description": "The states.json of a screen kept as a folder. A state names what fills each <bd-part> of the screen (a file of views/ or dialogs/, null for nothing), the files of data/ read over data/default.json, and the element it opens. The screen's own show and data hold for every state, which may say otherwise.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "profiles",
    "states"
  ],
  "properties": {
    "group": {
      "type": "string",
      "minLength": 1,
      "maxLength": 40,
      "pattern": "\\S",
      "description": "Where the screen is listed: screens with the same group stand together under its name. It changes nothing that is drawn."
    },
    "profiles": {
      "type": "array",
      "minItems": 1,
      "maxItems": 8,
      "uniqueItems": true,
      "items": {
        "type": "string",
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      }
    },
    "show": {
      "type": "object",
      "maxProperties": 20,
      "propertyNames": {
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "additionalProperties": {
        "oneOf": [
          {
            "type": "null"
          },
          {
            "type": "string",
            "pattern": "^(views|dialogs)/[a-z0-9][a-z0-9-]{0,39}$"
          }
        ]
      }
    },
    "data": {
      "type": "array",
      "maxItems": 8,
      "items": {
        "type": "string",
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      }
    },
    "states": {
      "type": "array",
      "minItems": 1,
      "maxItems": 200,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "show": {
            "type": "object",
            "maxProperties": 20,
            "propertyNames": {
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            },
            "additionalProperties": {
              "oneOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string",
                  "pattern": "^(views|dialogs)/[a-z0-9][a-z0-9-]{0,39}$"
                }
              ]
            }
          },
          "data": {
            "type": "array",
            "maxItems": 8,
            "items": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            }
          },
          "open": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,32}(/[A-Za-z0-9_-]{1,32}){0,8}$"
          }
        }
      }
    }
  }
} as const;

export type DesignScreenStates = FromSchema<typeof designScreenStatesSchema>;

export const checkDesignScreenStates: Check<DesignScreenStates> = /* @__PURE__ */ checker(designScreenStates);
