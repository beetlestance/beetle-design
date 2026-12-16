// Generated from contracts/schemas/push-token-status.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { pushTokenStatus } from './validators.js';

export const pushTokenStatusSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/push-token-status.json",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "configured"
  ],
  "properties": {
    "configured": {
      "type": "boolean"
    }
  }
} as const;

export type PushTokenStatus = FromSchema<typeof pushTokenStatusSchema>;

export const checkPushTokenStatus: Check<PushTokenStatus> = checker(pushTokenStatus);
