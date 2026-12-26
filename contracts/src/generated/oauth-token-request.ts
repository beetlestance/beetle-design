// Generated from contracts/schemas/oauth-token-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { oauthTokenRequest } from './oauth-token-request.validator.js';

export const oauthTokenRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/oauth-token-request.schema.json",
  "title": "OauthTokenRequest",
  "description": "The form-encoded exchange of an authorization code (RFC 6749, RFC 7636); each parameter at most once.",
  "type": "object",
  "additionalProperties": true,
  "required": [
    "grant_type"
  ],
  "properties": {
    "grant_type": {
      "type": "string",
      "maxLength": 64
    },
    "code": {
      "type": "string",
      "maxLength": 128
    },
    "redirect_uri": {
      "type": "string",
      "maxLength": 512
    },
    "client_id": {
      "type": "string",
      "maxLength": 64
    },
    "code_verifier": {
      "type": "string",
      "maxLength": 128
    },
    "resource": {
      "type": "string",
      "maxLength": 2048
    }
  }
} as const;

export type OauthTokenRequest = FromSchema<typeof oauthTokenRequestSchema>;

export const checkOauthTokenRequest: Check<OauthTokenRequest> = /* @__PURE__ */ checker(oauthTokenRequest);
