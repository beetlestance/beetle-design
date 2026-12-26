// Generated from contracts/schemas/chunk-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { chunkResponse } from './chunk-response.validator.js';

export const chunkResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/chunk-response.schema.json",
  "title": "ChunkResponse",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "sha256",
    "offset",
    "size",
    "complete"
  ],
  "properties": {
    "sha256": {
      "type": "string",
      "pattern": "^[0-9a-f]{64}$"
    },
    "offset": {
      "type": "integer",
      "minimum": 0
    },
    "size": {
      "type": "integer",
      "minimum": 1
    },
    "complete": {
      "type": "boolean"
    }
  }
} as const;

export type ChunkResponse = FromSchema<typeof chunkResponseSchema>;

export const checkChunkResponse: Check<ChunkResponse> = /* @__PURE__ */ checker(chunkResponse);
