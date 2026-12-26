// Generated from contracts/schemas/sides-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sidesResponse } from './sides-response.validator.js';

export const sidesResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/sides-response.schema.json",
  "title": "SidesResponse",
  "description": "Which sides a project has: its live design, its implementation's uploaded screenshots, or both. They pair by id.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "design",
    "implementation"
  ],
  "properties": {
    "design": {
      "type": "boolean"
    },
    "implementation": {
      "type": "boolean"
    }
  }
} as const;

export type SidesResponse = FromSchema<typeof sidesResponseSchema>;

export const checkSidesResponse: Check<SidesResponse> = /* @__PURE__ */ checker(sidesResponse);
