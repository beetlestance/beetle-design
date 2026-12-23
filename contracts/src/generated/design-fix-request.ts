// Generated from contracts/schemas/design-fix-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designFixRequest } from './validators.js';

export const designFixRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-fix-request.schema.json",
  "title": "DesignFixRequest",
  "description": "An agent marks a comment fixed: what changed and the version that has the fix.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "note",
    "version"
  ],
  "properties": {
    "note": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    }
  }
} as const;

export type DesignFixRequest = FromSchema<typeof designFixRequestSchema>;

export const checkDesignFixRequest: Check<DesignFixRequest> = checker(designFixRequest);
