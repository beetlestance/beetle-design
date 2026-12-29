// Generated from contracts/schemas/design-flows.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designFlows } from './design-flows.validator.js';

export const designFlowsSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-flows.schema.json",
  "title": "DesignFlows",
  "description": "A design's flows.json: the ways through its screens worth playing, and the people the design can be viewed as in Play. A flow says who goes through it, where it starts, what they press and where it should end; the interactions say what lies between.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "flows"
  ],
  "properties": {
    "flows": {
      "type": "array",
      "maxItems": 50,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "start"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "name": {
            "type": "string",
            "minLength": 1,
            "maxLength": 80
          },
          "goal": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "What playing it is for, in a few words."
          },
          "actor": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$",
            "description": "The id of one of actors."
          },
          "start": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
            "description": "A screen, or screen.state."
          },
          "steps": {
            "type": "array",
            "minItems": 1,
            "maxItems": 30,
            "description": "What happens, in order: each a press's name, or { do, result } for another outcome.",
            "items": {
              "oneOf": [
                {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                },
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "do"
                  ],
                  "properties": {
                    "do": {
                      "type": "string",
                      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                    },
                    "result": {
                      "type": "string",
                      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                    }
                  }
                }
              ]
            }
          },
          "ends": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
            "description": "Where the steps arrive: a screen or screen.state."
          }
        },
        "dependentRequired": {
          "steps": [
            "ends"
          ]
        }
      }
    },
    "actors": {
      "type": "array",
      "maxItems": 10,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "start"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "name": {
            "type": "string",
            "minLength": 1,
            "maxLength": 80
          },
          "start": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
            "description": "A screen, or screen.state."
          },
          "sees": {
            "type": "array",
            "maxItems": 500,
            "uniqueItems": true,
            "items": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$"
            },
            "description": "What is drawn for them as it is: whole screens, or single states."
          },
          "instead": {
            "type": "object",
            "maxProperties": 500,
            "propertyNames": {
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$"
            },
            "additionalProperties": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$"
            },
            "description": "Where an interaction or a flow's start leads to the key's place, this actor is taken to the value instead."
          }
        }
      }
    }
  }
} as const;

export type DesignFlows = FromSchema<typeof designFlowsSchema>;

export const checkDesignFlows: Check<DesignFlows> = /* @__PURE__ */ checker(designFlows);
