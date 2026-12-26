// Generated from contracts/schemas/bundle-manifest.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { bundleManifest } from './bundle-manifest.validator.js';

export const bundleManifestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/bundle-manifest.schema.json",
  "title": "BundleManifest",
  "description": "One review bundle: every case, shot, scan, finding and board of one product revision. Paths are relative to the bundle folder.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "product",
    "skins",
    "viewports",
    "cases",
    "shots",
    "scans",
    "findings",
    "boards"
  ],
  "properties": {
    "version": {
      "const": 1
    },
    "product": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "name",
        "revision",
        "generatedAt",
        "generator"
      ],
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "revision": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "generatedAt": {
          "type": "string",
          "format": "date-time"
        },
        "generator": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        }
      }
    },
    "skins": {
      "type": "array",
      "minItems": 1,
      "maxItems": 32,
      "items": {
        "$ref": "#/$defs/labelled"
      }
    },
    "viewports": {
      "type": "array",
      "minItems": 1,
      "maxItems": 32,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "label",
          "width"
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
            "minimum": 1,
            "maximum": 16384
          }
        }
      }
    },
    "caseList": {
      "description": "Whether the bundle was made from a case list that says which cases should exist. Without it, a bundle has a case list when any case is not unlisted.",
      "type": "boolean"
    },
    "cases": {
      "type": "array",
      "maxItems": 20000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "section",
          "title",
          "status",
          "expectedViewports"
        ],
        "properties": {
          "id": {
            "$ref": "#/$defs/id"
          },
          "section": {
            "$ref": "#/$defs/label"
          },
          "title": {
            "$ref": "#/$defs/label"
          },
          "board": {
            "type": "string",
            "maxLength": 200
          },
          "status": {
            "enum": [
              "captured",
              "known-issue",
              "not-written",
              "unlisted"
            ]
          },
          "note": {
            "type": "string",
            "maxLength": 2000
          },
          "expectedViewports": {
            "type": "array",
            "maxItems": 32,
            "items": {
              "$ref": "#/$defs/id"
            }
          },
          "expectedSkins": {
            "type": "array",
            "maxItems": 32,
            "items": {
              "$ref": "#/$defs/id"
            }
          }
        }
      }
    },
    "shots": {
      "type": "array",
      "maxItems": 20000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "case",
          "variant",
          "skin",
          "viewport",
          "file",
          "width",
          "height",
          "sha256"
        ],
        "properties": {
          "id": {
            "$ref": "#/$defs/id"
          },
          "case": {
            "$ref": "#/$defs/id"
          },
          "variant": {
            "type": "string",
            "maxLength": 80
          },
          "skin": {
            "$ref": "#/$defs/id"
          },
          "viewport": {
            "$ref": "#/$defs/id"
          },
          "file": {
            "$ref": "#/$defs/path"
          },
          "width": {
            "$ref": "#/$defs/pixels"
          },
          "height": {
            "$ref": "#/$defs/pixels"
          },
          "sha256": {
            "$ref": "#/$defs/sha256"
          },
          "evidence": {
            "description": "A screenshot comparison that failed in the run that made the bundle: the shot is the expected image (the baseline), these are this run's images.",
            "type": "object",
            "additionalProperties": false,
            "minProperties": 1,
            "properties": {
              "actual": {
                "$ref": "#/$defs/path"
              },
              "diff": {
                "$ref": "#/$defs/path"
              }
            }
          }
        }
      }
    },
    "scans": {
      "type": "array",
      "maxItems": 100000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "shot",
          "tool"
        ],
        "properties": {
          "shot": {
            "$ref": "#/$defs/id"
          },
          "tool": {
            "$ref": "#/$defs/label"
          }
        }
      }
    },
    "findings": {
      "type": "array",
      "maxItems": 100000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "shot",
          "tool",
          "rule",
          "impact",
          "message"
        ],
        "properties": {
          "shot": {
            "$ref": "#/$defs/id"
          },
          "tool": {
            "$ref": "#/$defs/label"
          },
          "rule": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120
          },
          "impact": {
            "enum": [
              "critical",
              "serious",
              "moderate",
              "minor"
            ]
          },
          "message": {
            "type": "string",
            "minLength": 1,
            "maxLength": 2000
          },
          "selector": {
            "type": "string",
            "maxLength": 2000
          },
          "snippet": {
            "description": "The element's HTML, as the check saw it.",
            "type": "string",
            "maxLength": 2000
          },
          "unmeasured": {
            "description": "Why the finding has no box on the screenshot.",
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "box": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "x",
              "y",
              "width",
              "height"
            ],
            "properties": {
              "x": {
                "type": "integer",
                "minimum": 0,
                "maximum": 16384
              },
              "y": {
                "type": "integer",
                "minimum": 0,
                "maximum": 16384
              },
              "width": {
                "$ref": "#/$defs/pixels"
              },
              "height": {
                "$ref": "#/$defs/pixels"
              }
            }
          }
        }
      }
    },
    "boards": {
      "type": "array",
      "maxItems": 20000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "case",
          "viewport",
          "file"
        ],
        "properties": {
          "case": {
            "$ref": "#/$defs/id"
          },
          "viewport": {
            "$ref": "#/$defs/id"
          },
          "file": {
            "$ref": "#/$defs/path"
          }
        }
      }
    }
  },
  "$defs": {
    "id": {
      "type": "string",
      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$"
    },
    "label": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "labelled": {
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
    },
    "path": {
      "description": "Relative to the bundle folder: no leading slash, no backslash, no empty, dot or dot-dot segment.",
      "type": "string",
      "maxLength": 1024,
      "pattern": "^(?!/)(?!.*(?:^|/)\\.{1,2}(?:/|$))(?!.*//)[A-Za-z0-9._@+-][A-Za-z0-9._@+/-]*$"
    },
    "pixels": {
      "type": "integer",
      "minimum": 1,
      "maximum": 16384
    },
    "sha256": {
      "type": "string",
      "pattern": "^[0-9a-f]{64}$"
    }
  }
} as const;

export type BundleManifest = FromSchema<typeof bundleManifestSchema>;

export const checkBundleManifest: Check<BundleManifest> = /* @__PURE__ */ checker(bundleManifest);
