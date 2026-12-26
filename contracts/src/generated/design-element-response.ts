// Generated from contracts/schemas/design-element-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designElementResponse } from './design-element-response.validator.js';

export const designElementResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-element-response.schema.json",
  "title": "DesignElementResponse",
  "description": "One element's markup, with its children.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "file",
    "id",
    "line",
    "markup"
  ],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "file": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120,
      "description": "A workspace path, such as screens/inbox.html."
    },
    "id": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,32}$",
      "description": "An element's data-id within its file."
    },
    "line": {
      "type": "integer",
      "minimum": 1
    },
    "markup": {
      "type": "string"
    },
    "address": {
      "type": "string",
      "maxLength": 300,
      "description": "The address asked for, such as m1/title, when the element is one a component draws; file and id say where it is written."
    },
    "screens": {
      "type": "integer",
      "minimum": 0,
      "description": "With address: how many screens use that component. An edit to it changes all of them."
    }
  }
} as const;

export type DesignElementResponse = FromSchema<typeof designElementResponseSchema>;

export const checkDesignElementResponse: Check<DesignElementResponse> = /* @__PURE__ */ checker(designElementResponse);
