// Generated from contracts/schemas/push-token-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { pushTokenResponse } from './validators.js';

export const pushTokenResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/push-token-response.json",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "token"
  ],
  "properties": {
    "token": {
      "type": "string",
      "pattern": "^bdp_[A-Za-z0-9_-]{43}$"
    }
  }
} as const;

export type PushTokenResponse = FromSchema<typeof pushTokenResponseSchema>;

export const checkPushTokenResponse: Check<PushTokenResponse> = checker(pushTokenResponse);
