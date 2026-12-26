// Generated from contracts/schemas/design-reopen-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designReopenRequest } from './design-reopen-request.validator.js';

export const designReopenRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-reopen-request.schema.json",
  "title": "DesignReopenRequest",
  "description": "A fixed comment is reopened; text says what is still wrong.",
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "text": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    }
  }
} as const;

export type DesignReopenRequest = FromSchema<typeof designReopenRequestSchema>;

export const checkDesignReopenRequest: Check<DesignReopenRequest> = /* @__PURE__ */ checker(designReopenRequest);
