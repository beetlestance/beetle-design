// Generated from contracts/schemas/design-flows.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designFlows } from './design-flows.validator.js';

export const designFlowsSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-flows.schema.json",
  "title": "DesignFlows",
  "description": "A design's flows.json: the ways through its screens worth playing. A flow has a name and where it starts; the links (data-go) are its steps.",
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
          }
        }
      }
    }
  }
} as const;

export type DesignFlows = FromSchema<typeof designFlowsSchema>;

export const checkDesignFlows: Check<DesignFlows> = /* @__PURE__ */ checker(designFlows);
