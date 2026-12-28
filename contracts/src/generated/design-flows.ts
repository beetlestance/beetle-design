// Generated from contracts/schemas/design-flows.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designFlows } from './design-flows.validator.js';

export const designFlowsSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-flows.schema.json",
  "title": "DesignFlows",
  "description": "A design's flows.json: the ways through its screens worth playing. A flow has a name and where it starts, and may name its goal and the places it goes through; the links (data-go) lead between them. Actors are the people the design can be viewed as in Play.",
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
          "start": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
            "description": "A screen, or screen.state."
          },
          "goal": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "What playing it is for, in a few words."
          },
          "steps": {
            "type": "array",
            "minItems": 2,
            "maxItems": 30,
            "items": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$"
            },
            "description": "The places it goes through, in order, the start first: each a screen or screen.state."
          }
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
          "places": {
            "type": "object",
            "maxProperties": 300,
            "propertyNames": {
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$"
            },
            "additionalProperties": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$"
            },
            "description": "Where a link or a flow's start leads to the key's place, this actor is taken to the value instead."
          }
        }
      }
    }
  }
} as const;

export type DesignFlows = FromSchema<typeof designFlowsSchema>;

export const checkDesignFlows: Check<DesignFlows> = /* @__PURE__ */ checker(designFlows);
