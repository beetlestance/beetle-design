// Generated from contracts/schemas/error-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { errorResponse } from './validators.js';

export const errorResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/error-response.schema.json",
  "title": "ErrorResponse",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "error",
    "message"
  ],
  "properties": {
    "error": {
      "type": "string",
      "pattern": "^[a-z][a-z_]{1,63}$"
    },
    "message": {
      "type": "string",
      "minLength": 1,
      "maxLength": 1000
    },
    "reason": {
      "description": "A finer reason for some errors, such as invalid_viewer_entry's format, wildcard or owner.",
      "type": "string",
      "pattern": "^[a-z][a-z_]{1,31}$"
    }
  }
} as const;

export type ErrorResponse = FromSchema<typeof errorResponseSchema>;

export const checkErrorResponse: Check<ErrorResponse> = checker(errorResponse);
