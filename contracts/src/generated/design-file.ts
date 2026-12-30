// Generated from contracts/schemas/design-file.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designFile } from './design-file.validator.js';

export const designFileSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-file.schema.json",
  "title": "DesignFile",
  "description": "A design's design.json: its name, entry screen if it has screens, skins, viewports and content profiles. Ids are lower case, digits and hyphens.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "name",
    "skins",
    "viewports",
    "profiles"
  ],
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "entry": {
      "$ref": "#/$defs/id",
      "description": "The screen a design opens on: a screen it has. The first one when left out."
    },
    "skins": {
      "type": "array",
      "minItems": 1,
      "maxItems": 8,
      "items": {
        "$ref": "#/$defs/choice"
      }
    },
    "viewports": {
      "type": "array",
      "minItems": 1,
      "maxItems": 8,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "label",
          "width",
          "height"
        ],
        "properties": {
          "id": {
            "$ref": "#/$defs/id"
          },
          "label": {
            "$ref": "#/$defs/label"
          },
          "width": {
            "type": "integer",
            "minimum": 240,
            "maximum": 3840
          },
          "height": {
            "type": "integer",
            "minimum": 240,
            "maximum": 4320
          }
        }
      }
    },
    "profiles": {
      "type": "array",
      "minItems": 1,
      "maxItems": 8,
      "items": {
        "$ref": "#/$defs/choice"
      }
    },
    "move": {
      "type": "string",
      "pattern": "^-?[A-Za-z_][A-Za-z0-9_-]{0,63}$",
      "description": "The motion of styles/motion.css a screen arrives with in Play, where a link names none."
    },
    "screens": {
      "type": "array",
      "maxItems": 200,
      "uniqueItems": true,
      "items": {
        "$ref": "#/$defs/id"
      },
      "description": "The order screens are listed in. One not named comes after those named."
    },
    "rtl": {
      "type": "boolean",
      "description": "The design supports right-to-left languages, so screens are checked that way too."
    }
  },
  "$defs": {
    "id": {
      "type": "string",
      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
    },
    "label": {
      "type": "string",
      "minLength": 1,
      "maxLength": 40
    },
    "choice": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "label"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/id"
        },
        "label": {
          "$ref": "#/$defs/label"
        }
      }
    }
  }
} as const;

export type DesignFile = FromSchema<typeof designFileSchema>;

export const checkDesignFile: Check<DesignFile> = /* @__PURE__ */ checker(designFile);
