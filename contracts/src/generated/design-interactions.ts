// Generated from contracts/schemas/design-interactions.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designInteractions } from './design-interactions.validator.js';

export const designInteractionsSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-interactions.schema.json",
  "title": "DesignInteractions",
  "description": "A design's interactions.json: where a press leads on every screen, unless a screen or state says otherwise.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "on"
  ],
  "properties": {
    "on": {
      "type": "object",
      "maxProperties": 1000,
      "propertyNames": {
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "description": "By press name. null switches off one that would be inherited.",
      "additionalProperties": {
        "oneOf": [
          {
            "type": "null"
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "target"
            ],
            "properties": {
              "target": {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
                "description": "A state of this screen, screen.state, or back."
              },
              "move": {
                "type": "string",
                "pattern": "^-?[A-Za-z_][A-Za-z0-9_-]{0,63}$",
                "description": "A motion of styles/motion.css."
              },
              "by": {
                "enum": [
                  "itself",
                  "typing"
                ],
                "description": "Nobody presses it."
              },
              "or": {
                "type": "object",
                "maxProperties": 8,
                "propertyNames": {
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                },
                "additionalProperties": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
                  "description": "A state of this screen, screen.state, or back."
                },
                "description": "Other outcomes, by name."
              }
            }
          }
        ]
      }
    }
  }
} as const;

export type DesignInteractions = FromSchema<typeof designInteractionsSchema>;

export const checkDesignInteractions: Check<DesignInteractions> = /* @__PURE__ */ checker(designInteractions);
