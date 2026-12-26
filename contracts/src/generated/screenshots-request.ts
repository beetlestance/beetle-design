// Generated from contracts/schemas/screenshots-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { screenshotsRequest } from './screenshots-request.validator.js';

export const screenshotsRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/screenshots-request.schema.json",
  "title": "ScreenshotsRequest",
  "description": "Which screenshots are kept: each project's newest versions, or all.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "keep"
  ],
  "properties": {
    "keep": {
      "enum": [
        "newest",
        "all"
      ]
    }
  }
} as const;

export type ScreenshotsRequest = FromSchema<typeof screenshotsRequestSchema>;

export const checkScreenshotsRequest: Check<ScreenshotsRequest> = /* @__PURE__ */ checker(screenshotsRequest);
