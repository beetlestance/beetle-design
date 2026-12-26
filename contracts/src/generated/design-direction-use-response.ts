// Generated from contracts/schemas/design-direction-use-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designDirectionUseResponse } from './design-direction-use-response.validator.js';

export const designDirectionUseResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-direction-use-response.schema.json",
  "title": "DesignDirectionUseResponse",
  "description": "The used direction and the named version it made.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "direction",
    "version"
  ],
  "properties": {
    "direction": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name",
        "sentence",
        "state",
        "from",
        "head",
        "createdAt",
        "by",
        "differs",
        "comments",
        "editing",
        "closed",
        "version"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[0-9a-f]{32}$",
          "description": "Send it as the direction query parameter of the design's operations."
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        },
        "sentence": {
          "type": "string",
          "minLength": 1,
          "maxLength": 160
        },
        "state": {
          "enum": [
            "open",
            "used",
            "closed"
          ]
        },
        "from": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "id",
            "seq",
            "name",
            "after"
          ],
          "properties": {
            "id": {
              "type": "string",
              "pattern": "^[0-9a-f]{32}$"
            },
            "seq": {
              "type": "integer",
              "minimum": 1
            },
            "name": {
              "oneOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string",
                  "pattern": "^v[1-9][0-9]{0,5}$"
                }
              ]
            },
            "after": {
              "oneOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string",
                  "pattern": "^v[1-9][0-9]{0,5}$",
                  "description": "The newest named version at or before it."
                }
              ]
            }
          },
          "description": "The design version it started from; files it did not change follow this version."
        },
        "head": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "id",
            "seq",
            "name",
            "message",
            "createdAt",
            "by"
          ],
          "properties": {
            "id": {
              "type": "string",
              "pattern": "^[0-9a-f]{32}$"
            },
            "seq": {
              "type": "integer",
              "minimum": 1,
              "description": "The checkpoint number within the design, from 1."
            },
            "name": {
              "oneOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string",
                  "pattern": "^v[1-9][0-9]{0,5}$"
                }
              ],
              "description": "v1, v2, … for a named version; null for a checkpoint."
            },
            "message": {
              "oneOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 500
                }
              ]
            },
            "createdAt": {
              "type": "string",
              "format": "date-time"
            },
            "by": {
              "type": "string",
              "minLength": 1,
              "maxLength": 200,
              "description": "Who made it: installation, local, user:<id> or agent:<name>."
            }
          },
          "description": "Its newest checkpoint: send its id as base to edit it. seq counts within the direction."
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "by": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "differs": {
          "type": "array",
          "maxItems": 600,
          "items": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "description": "The screens it changed against the version it started from: their own file, a component they place, their states, or a file every screen shares."
        },
        "comments": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "open",
            "fixed",
            "resolved"
          ],
          "properties": {
            "open": {
              "type": "integer",
              "minimum": 0,
              "description": "Open or reopened."
            },
            "fixed": {
              "type": "integer",
              "minimum": 0
            },
            "resolved": {
              "type": "integer",
              "minimum": 0
            }
          }
        },
        "editing": {
          "type": "array",
          "maxItems": 300,
          "items": {
            "$ref": "#/$defs/lock"
          },
          "description": "The screens agents are editing now."
        },
        "closed": {
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "at",
                "by",
                "for"
              ],
              "properties": {
                "at": {
                  "type": "string",
                  "format": "date-time"
                },
                "by": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 200
                },
                "for": {
                  "oneOf": [
                    {
                      "type": "null"
                    },
                    {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 40,
                      "description": "The name of the direction used instead; null when a person closed it or it is the one used."
                    }
                  ]
                }
              },
              "description": "When and by whom it stopped being open."
            }
          ]
        },
        "version": {
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "name"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "pattern": "^[0-9a-f]{32}$"
                },
                "name": {
                  "oneOf": [
                    {
                      "type": "null"
                    },
                    {
                      "type": "string",
                      "pattern": "^v[1-9][0-9]{0,5}$"
                    }
                  ]
                }
              },
              "description": "The design version it became, when it was used."
            }
          ]
        }
      }
    },
    "version": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "seq",
        "name",
        "message",
        "createdAt",
        "by"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[0-9a-f]{32}$"
        },
        "seq": {
          "type": "integer",
          "minimum": 1,
          "description": "The checkpoint number within the design, from 1."
        },
        "name": {
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "pattern": "^v[1-9][0-9]{0,5}$"
            }
          ],
          "description": "v1, v2, … for a named version; null for a checkpoint."
        },
        "message": {
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "minLength": 1,
              "maxLength": 500
            }
          ]
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "by": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200,
          "description": "Who made it: installation, local, user:<id> or agent:<name>."
        }
      }
    }
  },
  "$defs": {
    "lock": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "screen",
        "agent",
        "by",
        "since",
        "expiresAt"
      ],
      "properties": {
        "screen": {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
        },
        "agent": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40,
          "description": "The agent's own name, or the credential's when it gave none."
        },
        "by": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200,
          "description": "The credential that holds it: token:<id>, service:<id>, local or user:<id>."
        },
        "since": {
          "type": "string",
          "format": "date-time"
        },
        "expiresAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    }
  }
} as const;

export type DesignDirectionUseResponse = FromSchema<typeof designDirectionUseResponseSchema>;

export const checkDesignDirectionUseResponse: Check<DesignDirectionUseResponse> = /* @__PURE__ */ checker(designDirectionUseResponse);
