// Generated from contracts/schemas/upload-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { uploadResponse } from './validators.js';

export const uploadResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/upload-response.schema.json",
  "title": "UploadResponse",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "id",
    "missing",
    "chunkSize"
  ],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "missing": {
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[0-9a-f]{64}$"
      }
    },
    "chunkSize": {
      "type": "integer",
      "minimum": 1
    }
  }
} as const;

export type UploadResponse = FromSchema<typeof uploadResponseSchema>;

export const checkUploadResponse: Check<UploadResponse> = checker(uploadResponse);
