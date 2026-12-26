// Generated from contracts/schemas/consent-redirect-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { consentRedirectResponse } from './consent-redirect-response.validator.js';

export const consentRedirectResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/consent-redirect-response.schema.json",
  "title": "ConsentRedirectResponse",
  "description": "Where the browser returns to the client: its registered redirect URI with the code or the refusal.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "redirect"
  ],
  "properties": {
    "redirect": {
      "type": "string",
      "minLength": 1,
      "maxLength": 8192
    }
  }
} as const;

export type ConsentRedirectResponse = FromSchema<typeof consentRedirectResponseSchema>;

export const checkConsentRedirectResponse: Check<ConsentRedirectResponse> = /* @__PURE__ */ checker(consentRedirectResponse);
