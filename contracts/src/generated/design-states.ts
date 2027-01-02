// Generated from contracts/schemas/design-states.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designStates } from './design-states.validator.js';

export const designStatesSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-states.schema.json",
  "title": "DesignStates",
  "description": "A design's states.json: per screen, the content profiles it claims and its states. A state's start condition opens one element (by its data-id, or, for one a component draws, its address such as m1/mn); `default` has none.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "screens"
  ],
  "properties": {
    "screens": {
      "type": "object",
      "maxProperties": 200,
      "propertyNames": {
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "additionalProperties": {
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
          "states": {
            "type": "array",
            "minItems": 1,
            "maxItems": 1000,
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
                "start": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "open"
                  ],
                  "properties": {
                    "open": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9_-]{1,64}(/[A-Za-z0-9_-]{1,64}){0,8}$"
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
} as const;

export type DesignStates = FromSchema<typeof designStatesSchema>;

export const checkDesignStates: Check<DesignStates> = /* @__PURE__ */ checker(designStates);
