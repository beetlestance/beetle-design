// Generated from contracts/schemas/batch-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { batchResponse } from './batch-response.validator.js';

export const batchResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/batch-response.schema.json",
  "title": "BatchResponse",
  "description": "Every file of a batch is stored: how many and their bytes.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "files",
    "bytes"
  ],
  "properties": {
    "files": {
      "type": "integer",
      "minimum": 1
    },
    "bytes": {
      "type": "integer",
      "minimum": 1
    }
  }
} as const;

export type BatchResponse = FromSchema<typeof batchResponseSchema>;

export const checkBatchResponse: Check<BatchResponse> = /* @__PURE__ */ checker(batchResponse);
