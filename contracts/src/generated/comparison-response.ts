// Generated from contracts/schemas/comparison-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { comparisonResponse } from './comparison-response.validator.js';

export const comparisonResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/comparison-response.schema.json",
  "title": "ComparisonResponse",
  "description": "Two revisions of one project matched capture by capture from their manifests: counts and each capture's change, in the After revision's section and case order, then cases only Before has. Unchanged entries are included only with unchanged=1; counts.unchanged always counts them, and an After capture with no entry is unchanged.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "project",
    "before",
    "after",
    "counts",
    "entries"
  ],
  "properties": {
    "project": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        }
      }
    },
    "before": {
      "$ref": "#/$defs/revision"
    },
    "after": {
      "$ref": "#/$defs/revision"
    },
    "counts": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "changed",
        "added",
        "removed",
        "ambiguous",
        "unchanged"
      ],
      "properties": {
        "changed": {
          "type": "integer",
          "minimum": 0
        },
        "added": {
          "type": "integer",
          "minimum": 0
        },
        "removed": {
          "type": "integer",
          "minimum": 0
        },
        "ambiguous": {
          "type": "integer",
          "minimum": 0
        },
        "unchanged": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "entries": {
      "type": "array",
      "maxItems": 40000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "kind",
          "case",
          "variant",
          "skin",
          "viewport",
          "before",
          "after"
        ],
        "properties": {
          "kind": {
            "enum": [
              "changed",
              "added",
              "removed",
              "ambiguous",
              "unchanged"
            ]
          },
          "case": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "variant": {
            "type": "string",
            "maxLength": 80
          },
          "skin": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "viewport": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "before": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/capture"
              }
            ]
          },
          "after": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/capture"
              }
            ]
          }
        }
      }
    }
  },
  "$defs": {
    "revision": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "label",
        "createdAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[0-9a-f]{32}$"
        },
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "cleared": {
          "type": "string",
          "format": "date-time",
          "description": "When its pictures were cleared (which screenshots are kept); absent while it has them."
        }
      }
    },
    "capture": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "shot",
        "sha256",
        "width",
        "height"
      ],
      "properties": {
        "shot": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "sha256": {
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        },
        "width": {
          "type": "integer",
          "minimum": 1,
          "maximum": 16384
        },
        "height": {
          "type": "integer",
          "minimum": 1,
          "maximum": 16384
        }
      }
    }
  }
} as const;

export type ComparisonResponse = FromSchema<typeof comparisonResponseSchema>;

export const checkComparisonResponse: Check<ComparisonResponse> = /* @__PURE__ */ checker(comparisonResponse);
