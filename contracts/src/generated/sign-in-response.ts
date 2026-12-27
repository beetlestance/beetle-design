// Generated from contracts/schemas/sign-in-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { signInResponse } from './sign-in-response.validator.js';

export const signInResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/sign-in-response.schema.json",
  "title": "SignInResponse",
  "description": "What the sign-in page shows on a network installation: the OpenID Connect provider's name (BEETLE_DESIGN_OIDC_NAME, else the issuer's host; never the client or its secret), how long a session lasts, and whether the first sign-in has chosen an owner yet.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "provider",
    "sessionHours",
    "owned"
  ],
  "properties": {
    "provider": {
      "type": "string",
      "minLength": 1,
      "maxLength": 255
    },
    "sessionHours": {
      "type": "integer",
      "minimum": 1,
      "maximum": 24
    },
    "owned": {
      "type": "boolean"
    }
  }
} as const;

export type SignInResponse = FromSchema<typeof signInResponseSchema>;

export const checkSignInResponse: Check<SignInResponse> = /* @__PURE__ */ checker(signInResponse);
