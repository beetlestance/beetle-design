// Generated from contracts/schemas/design-sorted.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designSorted } from './design-sorted.validator.js';

export const designSortedSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-sorted.schema.json",
  "title": "DesignSorted",
  "description": "A content value that breaks a screen, sorted once: a bug, expected, or one that cannot happen.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "id",
    "screen",
    "field",
    "problem",
    "value",
    "choice",
    "schema",
    "says",
    "version",
    "at",
    "by"
  ],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^s[0-9a-f]{12}$"
    },
    "screen": {
      "type": "string",
      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
    },
    "field": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200,
      "description": "The content field: a key, or list.key for a field of a list's rows."
    },
    "problem": {
      "type": "string",
      "pattern": "^[a-z][a-z-]{0,59}(:[A-Za-z0-9.+-]{1,40})?$",
      "description": "The check's rule that the value breaks, with the kind of value after a colon when it has no size: text-spills-out, or text-spills-out:emoji."
    },
    "value": {
      "type": "string",
      "minLength": 1,
      "maxLength": 60,
      "description": "The kind of value tried, such as words, word, rows or empty."
    },
    "size": {
      "type": "integer",
      "minimum": 0,
      "maximum": 100000,
      "description": "The smallest size that broke, in characters or rows."
    },
    "choice": {
      "enum": [
        "bug",
        "expected",
        "never"
      ],
      "description": "bug: the design should hold it (a comment says so). expected: it may look like this. never: the product cannot send it."
    },
    "comment": {
      "type": "string",
      "pattern": "^c[0-9a-f]{12}$",
      "description": "The comment of a bug, on the same screen."
    },
    "limit": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "name",
        "value"
      ],
      "description": "The schema limit that would rule the value out; the schema is not changed.",
      "properties": {
        "name": {
          "enum": [
            "maxLength",
            "maxItems"
          ]
        },
        "value": {
          "type": "integer",
          "minimum": 0,
          "maximum": 100000
        }
      }
    },
    "also": {
      "type": "array",
      "maxItems": 200,
      "description": "The other fields a finding of several stands for, each with its own fingerprint: the answer holds for each while its schema is the same. Left out by an answer from before, which holds for `field` alone.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "field",
          "schema"
        ],
        "properties": {
          "field": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "schema": {
            "type": "string",
            "pattern": "^[0-9a-f]{8,32}$"
          }
        }
      }
    },
    "schema": {
      "type": "string",
      "pattern": "^[0-9a-f]{8,32}$",
      "description": "A fingerprint of the field's schema: the answer holds while it is the same."
    },
    "says": {
      "type": "string",
      "minLength": 1,
      "maxLength": 400,
      "description": "The problem in words."
    },
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$",
      "description": "The design's version it was seen in."
    },
    "browser": {
      "type": "string",
      "pattern": "^[A-Za-z][A-Za-z0-9 ._-]{0,59}$",
      "description": "The browser and system it was seen in, such as Chrome 142 on macOS: another may lay the page out differently."
    },
    "at": {
      "type": "string",
      "format": "date-time"
    },
    "by": {
      "type": "string",
      "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
    }
  }
} as const;

export type DesignSorted = FromSchema<typeof designSortedSchema>;

export const checkDesignSorted: Check<DesignSorted> = /* @__PURE__ */ checker(designSorted);
