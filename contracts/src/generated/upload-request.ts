// Generated from contracts/schemas/upload-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { uploadRequest } from './upload-request.validator.js';

export const uploadRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/upload-request.schema.json",
  "title": "UploadRequest",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "files"
  ],
  "properties": {
    "project": {
      "type": "string",
      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$"
    },
    "design": {
      "type": "string",
      "pattern": "^(v[1-9][0-9]{0,5}|[0-9a-f]{32})$",
      "description": "The named version of the project's design that the screenshots were built from, by name or id; it needs project."
    },
    "files": {
      "type": "array",
      "minItems": 1,
      "maxItems": 40001,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "path",
          "size",
          "sha256"
        ],
        "properties": {
          "path": {
            "description": "Relative to the bundle folder: no leading slash, no backslash, no empty, dot or dot-dot segment.",
            "type": "string",
            "maxLength": 1024,
            "pattern": "^(?!/)(?!.*(?:^|/)\\.{1,2}(?:/|$))(?!.*//)[A-Za-z0-9._@+-][A-Za-z0-9._@+/-]*$"
          },
          "size": {
            "type": "integer",
            "minimum": 1,
            "maximum": 41943040
          },
          "sha256": {
            "type": "string",
            "pattern": "^[0-9a-f]{64}$"
          }
        }
      }
    },
    "organisation": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$",
      "description": "The organisation a new project goes into; the oldest you may create in when left out. For an existing project it must be its own."
    }
  }
} as const;

export type UploadRequest = FromSchema<typeof uploadRequestSchema>;

export const checkUploadRequest: Check<UploadRequest> = /* @__PURE__ */ checker(uploadRequest);
