// Generated from contracts/schemas/design-reply-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designReplyRequest } from './design-reply-request.validator.js';

export const designReplyRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-reply-request.schema.json",
  "title": "DesignReplyRequest",
  "description": "A reply on a comment that is not resolved. It never changes the status.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "text"
  ],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^r[0-9a-f]{12}$",
      "description": "The reply's id, chosen by the sender, so that sending it again after a lost answer adds no second one: the comment is answered as it is, also when the text sent now differs."
    },
    "text": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    }
  }
} as const;

export type DesignReplyRequest = FromSchema<typeof designReplyRequestSchema>;

export const checkDesignReplyRequest: Check<DesignReplyRequest> = /* @__PURE__ */ checker(designReplyRequest);
