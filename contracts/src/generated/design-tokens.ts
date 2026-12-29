// Generated from contracts/schemas/design-tokens.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designTokens } from './design-tokens.validator.js';

export const designTokensSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-tokens.schema.json",
  "title": "DesignTokens",
  "description": "A design's tokens.json: values per skin and values for every skin. A token `color.bg` becomes the CSS custom property `--color-bg`; a value `{color.ink}` points at that token.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "skins",
    "all"
  ],
  "properties": {
    "skins": {
      "type": "object",
      "maxProperties": 8,
      "propertyNames": {
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "additionalProperties": {
        "$ref": "#/$defs/set"
      }
    },
    "all": {
      "$ref": "#/$defs/set"
    }
  },
  "$defs": {
    "set": {
      "type": "object",
      "maxProperties": 500,
      "propertyNames": {
        "pattern": "^[a-z][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39}){0,3}$"
      },
      "additionalProperties": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200,
        "pattern": "^(\\{[a-z][a-z0-9-]*(\\.[a-z0-9][a-z0-9-]*)*\\}|[^;{}<>]*)$"
      }
    }
  }
} as const;

export type DesignTokens = FromSchema<typeof designTokensSchema>;

export const checkDesignTokens: Check<DesignTokens> = /* @__PURE__ */ checker(designTokens);
