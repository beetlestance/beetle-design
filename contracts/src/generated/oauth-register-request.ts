// Generated from contracts/schemas/oauth-register-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { oauthRegisterRequest } from './oauth-register-request.validator.js';

export const oauthRegisterRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/oauth-register-request.schema.json",
  "title": "OauthRegisterRequest",
  "description": "An MCP client registering itself (RFC 7591). Public clients only; other metadata is accepted and ignored.",
  "type": "object",
  "additionalProperties": true,
  "required": [
    "redirect_uris"
  ],
  "properties": {
    "redirect_uris": {
      "type": "array",
      "minItems": 1,
      "maxItems": 5,
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 512
      }
    },
    "client_name": {
      "type": "string",
      "maxLength": 200
    },
    "token_endpoint_auth_method": {
      "type": "string",
      "maxLength": 64
    },
    "grant_types": {
      "type": "array",
      "maxItems": 10,
      "items": {
        "type": "string",
        "maxLength": 100
      }
    },
    "response_types": {
      "type": "array",
      "maxItems": 10,
      "items": {
        "type": "string",
        "maxLength": 100
      }
    }
  }
} as const;

export type OauthRegisterRequest = FromSchema<typeof oauthRegisterRequestSchema>;

export const checkOauthRegisterRequest: Check<OauthRegisterRequest> = /* @__PURE__ */ checker(oauthRegisterRequest);
