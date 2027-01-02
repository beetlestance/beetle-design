// Generated from contracts/schemas/design-screen-interactions.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designScreenInteractions } from './design-screen-interactions.validator.js';

export const designScreenInteractionsSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-screen-interactions.schema.json",
  "title": "DesignScreenInteractions",
  "description": "A screen's interactions.json: where each press leads on the screen (on), and in single states, which win.",
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "on": {
      "type": "object",
      "maxProperties": 1000,
      "propertyNames": {
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "description": "By press name. null switches off one that would be inherited.",
      "additionalProperties": {
        "oneOf": [
          {
            "type": "null"
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "target"
            ],
            "properties": {
              "target": {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
                "description": "A state of this screen, screen.state, or back."
              },
              "move": {
                "type": "string",
                "pattern": "^-?[A-Za-z_][A-Za-z0-9_-]{0,63}$",
                "description": "A motion of styles/motion.css."
              },
              "by": {
                "enum": [
                  "itself",
                  "typing"
                ],
                "description": "Nobody presses it."
              },
              "or": {
                "type": "object",
                "maxProperties": 8,
                "propertyNames": {
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                },
                "additionalProperties": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
                  "description": "A state of this screen, screen.state, or back."
                },
                "description": "Other outcomes, by name."
              }
            }
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "add"
            ],
            "properties": {
              "add": {
                "type": "array",
                "minItems": 1,
                "maxItems": 8,
                "uniqueItems": true,
                "items": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                },
                "description": "States of this screen whose own parts and data are laid over what is on view."
              },
              "remove": {
                "type": "array",
                "minItems": 1,
                "maxItems": 8,
                "uniqueItems": true,
                "items": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                },
                "description": "States of this screen to take off again."
              },
              "move": {
                "type": "string",
                "pattern": "^-?[A-Za-z_][A-Za-z0-9_-]{0,63}$",
                "description": "A motion of styles/motion.css."
              },
              "by": {
                "enum": [
                  "itself",
                  "typing"
                ],
                "description": "Nobody presses it."
              }
            }
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "remove"
            ],
            "properties": {
              "remove": {
                "type": "array",
                "minItems": 1,
                "maxItems": 8,
                "uniqueItems": true,
                "items": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                },
                "description": "States of this screen to take off again."
              },
              "move": {
                "type": "string",
                "pattern": "^-?[A-Za-z_][A-Za-z0-9_-]{0,63}$",
                "description": "A motion of styles/motion.css."
              },
              "by": {
                "enum": [
                  "itself",
                  "typing"
                ],
                "description": "Nobody presses it."
              }
            }
          }
        ]
      }
    },
    "states": {
      "type": "object",
      "maxProperties": 1000,
      "propertyNames": {
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "additionalProperties": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "on"
        ],
        "properties": {
          "on": {
            "type": "object",
            "maxProperties": 1000,
            "propertyNames": {
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            },
            "description": "By press name. null switches off one that would be inherited.",
            "additionalProperties": {
              "oneOf": [
                {
                  "type": "null"
                },
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "target"
                  ],
                  "properties": {
                    "target": {
                      "type": "string",
                      "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
                      "description": "A state of this screen, screen.state, or back."
                    },
                    "move": {
                      "type": "string",
                      "pattern": "^-?[A-Za-z_][A-Za-z0-9_-]{0,63}$",
                      "description": "A motion of styles/motion.css."
                    },
                    "by": {
                      "enum": [
                        "itself",
                        "typing"
                      ],
                      "description": "Nobody presses it."
                    },
                    "or": {
                      "type": "object",
                      "maxProperties": 8,
                      "propertyNames": {
                        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                      },
                      "additionalProperties": {
                        "type": "string",
                        "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
                        "description": "A state of this screen, screen.state, or back."
                      },
                      "description": "Other outcomes, by name."
                    }
                  }
                },
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "add"
                  ],
                  "properties": {
                    "add": {
                      "type": "array",
                      "minItems": 1,
                      "maxItems": 8,
                      "uniqueItems": true,
                      "items": {
                        "type": "string",
                        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                      },
                      "description": "States of this screen whose own parts and data are laid over what is on view."
                    },
                    "remove": {
                      "type": "array",
                      "minItems": 1,
                      "maxItems": 8,
                      "uniqueItems": true,
                      "items": {
                        "type": "string",
                        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                      },
                      "description": "States of this screen to take off again."
                    },
                    "move": {
                      "type": "string",
                      "pattern": "^-?[A-Za-z_][A-Za-z0-9_-]{0,63}$",
                      "description": "A motion of styles/motion.css."
                    },
                    "by": {
                      "enum": [
                        "itself",
                        "typing"
                      ],
                      "description": "Nobody presses it."
                    }
                  }
                },
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "remove"
                  ],
                  "properties": {
                    "remove": {
                      "type": "array",
                      "minItems": 1,
                      "maxItems": 8,
                      "uniqueItems": true,
                      "items": {
                        "type": "string",
                        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                      },
                      "description": "States of this screen to take off again."
                    },
                    "move": {
                      "type": "string",
                      "pattern": "^-?[A-Za-z_][A-Za-z0-9_-]{0,63}$",
                      "description": "A motion of styles/motion.css."
                    },
                    "by": {
                      "enum": [
                        "itself",
                        "typing"
                      ],
                      "description": "Nobody presses it."
                    }
                  }
                }
              ]
            }
          }
        }
      }
    }
  }
} as const;

export type DesignScreenInteractions = FromSchema<typeof designScreenInteractionsSchema>;

export const checkDesignScreenInteractions: Check<DesignScreenInteractions> = /* @__PURE__ */ checker(designScreenInteractions);
