// Generated from contracts/schemas/upload-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { uploadResponse } from './upload-response.validator.js';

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
    },
    "batch": {
      "description": "Present when the installation takes POST /uploads/{id}/batch: several whole files in one body of at most `bytes`, at most `files` of them.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "bytes",
        "files"
      ],
      "properties": {
        "bytes": {
          "type": "integer",
          "minimum": 1
        },
        "files": {
          "type": "integer",
          "minimum": 1
        }
      }
    }
  }
} as const;

export type UploadResponse = FromSchema<typeof uploadResponseSchema>;

export const checkUploadResponse: Check<UploadResponse> = /* @__PURE__ */ checker(uploadResponse);
