// Generated from contracts/schemas/screenshots-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { screenshotsResponse } from './screenshots-response.validator.js';

export const screenshotsResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/screenshots-response.schema.json",
  "title": "ScreenshotsResponse",
  "description": "What keeping only the newest versions would take now: the versions that would lose their pictures, and the bytes that would be freed.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "versions",
    "bytes"
  ],
  "properties": {
    "versions": {
      "type": "integer",
      "minimum": 0
    },
    "bytes": {
      "type": "integer",
      "minimum": 0
    }
  }
} as const;

export type ScreenshotsResponse = FromSchema<typeof screenshotsResponseSchema>;

export const checkScreenshotsResponse: Check<ScreenshotsResponse> = /* @__PURE__ */ checker(screenshotsResponse);
