// Generated from contracts/schemas/design-comment.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designComment } from './design-comment.validator.js';

export const designCommentSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-comment.schema.json",
  "title": "DesignComment",
  "description": "One comment on a design, pinned to an element of a version; the installation sets id, status, at, by, resolution stamps, reopenedAt, reopenedBy, resolvedAt, resolvedBy and history.",
  "type": "object",
  "additionalProperties": false,
  "dependentRequired": {
    "variant": [
      "component"
    ],
    "screen": [
      "state"
    ],
    "state": [
      "screen"
    ]
  },
  "required": [
    "id",
    "version",
    "element",
    "look",
    "text",
    "status",
    "at",
    "by"
  ],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^c[0-9a-f]{12}$"
    },
    "screen": {
      "type": "string",
      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
    },
    "state": {
      "type": "string",
      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
    },
    "style": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "page"
      ],
      "description": "For a comment on the Stylesheet: its page and, when an item was pressed, that token or motion by name. element.file is then tokens.json or styles/motion.css and element.id is style; screen and state say only where it was made from. It counts on no screen and ends no approval.",
      "properties": {
        "page": {
          "enum": [
            "colours",
            "type",
            "spacing",
            "radius",
            "shadow",
            "motion"
          ]
        },
        "name": {
          "type": "string",
          "pattern": "^-?[A-Za-z_][A-Za-z0-9_.-]{0,162}$"
        }
      }
    },
    "component": {
      "type": "string",
      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$",
      "description": "Set for a comment on a component: element.file is then components/<component>.html, and screen and state say only where the drawing it was made on took its content from. It counts on no screen and ends no approval."
    },
    "variant": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200,
      "description": "Which kind of the component was looked at: the properties that tell it apart, such as kind=quiet."
    },
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "element": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "file",
        "id",
        "fx",
        "fy"
      ],
      "properties": {
        "file": {
          "type": "string",
          "pattern": "^((screens|components)/[a-z0-9][a-z0-9-]{0,39}\\.html|tokens\\.json|styles/motion\\.css)$"
        },
        "id": {
          "type": "string",
          "pattern": "^[A-Za-z0-9_-]{1,64}(/[A-Za-z0-9_-]{1,64}){0,8}$"
        },
        "fx": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "fy": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "row": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "number"
          ],
          "description": "Which row of a list the element is on, since a list's rows share one address: its number from 1 and the start of its own text.",
          "properties": {
            "number": {
              "type": "integer",
              "minimum": 1,
              "maximum": 1000
            },
            "text": {
              "type": "string",
              "minLength": 1,
              "maxLength": 80
            }
          }
        }
      }
    },
    "look": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "skin",
        "viewport",
        "profile"
      ],
      "properties": {
        "skin": {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
        },
        "viewport": {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
        },
        "profile": {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
        },
        "browser": {
          "type": "string",
          "pattern": "^[A-Za-z][A-Za-z0-9 ._-]{0,59}$",
          "description": "The browser and system it was seen in, such as Chrome 142 on macOS: another may lay the page out differently."
        }
      }
    },
    "move": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "from",
        "to"
      ],
      "description": "Made while playing, right after a press moved the page: where it came from, where it went and the motion of styles/motion.css it moved by, none when it has none.",
      "properties": {
        "from": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "screen",
            "state"
          ],
          "properties": {
            "screen": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            },
            "state": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            }
          }
        },
        "to": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "screen",
            "state"
          ],
          "properties": {
            "screen": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            },
            "state": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            }
          }
        },
        "motion": {
          "type": "string",
          "pattern": "^-?[A-Za-z_][A-Za-z0-9_-]{0,63}$"
        }
      }
    },
    "text": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "history": {
      "type": "array",
      "maxItems": 200,
      "description": "What was done with it since it was made, oldest first: fixed (its note and version), reopened (what is still wrong, when said), replied and resolved. The installation writes it; a comment from before histories has none.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "kind",
          "at",
          "by"
        ],
        "properties": {
          "kind": {
            "enum": [
              "fixed",
              "reopened",
              "replied",
              "resolved"
            ]
          },
          "id": {
            "type": "string",
            "pattern": "^r[0-9a-f]{12}$",
            "description": "Of a reply sent with one."
          },
          "at": {
            "type": "string",
            "format": "date-time"
          },
          "by": {
            "type": "string",
            "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
          },
          "text": {
            "type": "string",
            "minLength": 1,
            "maxLength": 4000
          },
          "version": {
            "type": "string",
            "pattern": "^[0-9a-f]{32}$"
          }
        }
      }
    },
    "status": {
      "enum": [
        "open",
        "fixed",
        "resolved",
        "reopened"
      ]
    },
    "at": {
      "type": "string",
      "format": "date-time"
    },
    "by": {
      "type": "string",
      "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
    },
    "resolution": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "note",
        "version",
        "at",
        "by"
      ],
      "properties": {
        "note": {
          "type": "string",
          "minLength": 1,
          "maxLength": 4000
        },
        "version": {
          "type": "string",
          "pattern": "^[0-9a-f]{32}$"
        },
        "at": {
          "type": "string",
          "format": "date-time"
        },
        "by": {
          "type": "string",
          "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
        },
        "place": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "screen",
            "state",
            "element"
          ],
          "description": "Where the answer is now, in the version named: a screen, one of its states and an element of it or of a component.",
          "properties": {
            "screen": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            },
            "state": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            },
            "element": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "file",
                "id"
              ],
              "properties": {
                "file": {
                  "type": "string",
                  "pattern": "^(screens|components)/[a-z0-9][a-z0-9-]{0,39}\\.html$"
                },
                "id": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9_-]{1,64}(/[A-Za-z0-9_-]{1,64}){0,8}$"
                }
              }
            }
          }
        }
      }
    },
    "resolvedAt": {
      "type": "string",
      "format": "date-time"
    },
    "resolvedBy": {
      "type": "string",
      "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
    },
    "reopenedAt": {
      "type": "string",
      "format": "date-time"
    },
    "reopenedBy": {
      "type": "string",
      "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
    }
  }
} as const;

export type DesignComment = FromSchema<typeof designCommentSchema>;

export const checkDesignComment: Check<DesignComment> = /* @__PURE__ */ checker(designComment);
