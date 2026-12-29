// Generated from contracts/schemas/design-outline-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designOutlineResponse } from './design-outline-response.validator.js';

export const designOutlineResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-outline-response.schema.json",
  "title": "DesignOutlineResponse",
  "description": "A design in outline, for an agent to read instead of whole files: screens with their states and elements, components, classes, tokens and content keys, and who is editing.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "entry",
    "skins",
    "viewports",
    "profiles",
    "screens",
    "components",
    "styles",
    "tokens",
    "keys",
    "editing"
  ],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "entry": {
      "type": "string"
    },
    "skins": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "viewports": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "profiles": {
      "type": "array",
      "items": {
        "type": "string"
      }
    },
    "screens": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "file",
          "profiles",
          "states",
          "elements"
        ],
        "properties": {
          "id": {
            "type": "string"
          },
          "file": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          },
          "group": {
            "type": "string",
            "description": "The screen's group in states.json, where it has one."
          },
          "profiles": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "states": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "elements": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "tag"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9_-]{1,32}$",
                  "description": "An element's data-id within its file."
                },
                "tag": {
                  "type": "string",
                  "maxLength": 40
                },
                "parent": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9_-]{1,32}$",
                  "description": "An element's data-id within its file."
                },
                "class": {
                  "type": "string",
                  "maxLength": 300
                },
                "key": {
                  "type": "string",
                  "maxLength": 200,
                  "description": "data-text, data-v or a data-bind key."
                },
                "each": {
                  "type": "string",
                  "maxLength": 200
                },
                "use": {
                  "type": "string",
                  "maxLength": 40,
                  "description": "The component it places."
                },
                "data": {
                  "type": "string",
                  "maxLength": 200,
                  "description": "The content object a use reads from."
                },
                "slot": {
                  "type": "string",
                  "maxLength": 40,
                  "description": "The slot it goes into, or the one a <slot> offers."
                },
                "press": {
                  "type": "string",
                  "maxLength": 100,
                  "description": "What was pressed: a press name, prop:name, or {key} where the content gives it."
                },
                "text": {
                  "type": "string",
                  "maxLength": 60,
                  "description": "Literal text, cut to 60 characters."
                }
              }
            }
          },
          "parts": {
            "type": "array",
            "description": "The other files of a screen kept as a folder, whose own index.html is file: each view and dialog with its elements.",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "file",
                "elements"
              ],
              "properties": {
                "file": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 120,
                  "description": "A workspace path, such as screens/inbox.html."
                },
                "elements": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "id",
                      "tag"
                    ],
                    "properties": {
                      "id": {
                        "type": "string",
                        "pattern": "^[A-Za-z0-9_-]{1,32}$",
                        "description": "An element's data-id within its file."
                      },
                      "tag": {
                        "type": "string",
                        "maxLength": 40
                      },
                      "parent": {
                        "type": "string",
                        "pattern": "^[A-Za-z0-9_-]{1,32}$",
                        "description": "An element's data-id within its file."
                      },
                      "class": {
                        "type": "string",
                        "maxLength": 300
                      },
                      "key": {
                        "type": "string",
                        "maxLength": 200,
                        "description": "data-text, data-v or a data-bind key."
                      },
                      "each": {
                        "type": "string",
                        "maxLength": 200
                      },
                      "use": {
                        "type": "string",
                        "maxLength": 40,
                        "description": "The component it places."
                      },
                      "data": {
                        "type": "string",
                        "maxLength": 200,
                        "description": "The content object a use reads from."
                      },
                      "slot": {
                        "type": "string",
                        "maxLength": 40,
                        "description": "The slot it goes into, or the one a <slot> offers."
                      },
                      "press": {
                        "type": "string",
                        "maxLength": 100,
                        "description": "What was pressed: a press name, prop:name, or {key} where the content gives it."
                      },
                      "text": {
                        "type": "string",
                        "maxLength": 60,
                        "description": "Literal text, cut to 60 characters."
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    "components": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "name",
          "file",
          "elements"
        ],
        "properties": {
          "name": {
            "type": "string"
          },
          "file": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          },
          "elements": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "tag"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9_-]{1,32}$",
                  "description": "An element's data-id within its file."
                },
                "tag": {
                  "type": "string",
                  "maxLength": 40
                },
                "parent": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9_-]{1,32}$",
                  "description": "An element's data-id within its file."
                },
                "class": {
                  "type": "string",
                  "maxLength": 300
                },
                "key": {
                  "type": "string",
                  "maxLength": 200,
                  "description": "data-text, data-v or a data-bind key."
                },
                "each": {
                  "type": "string",
                  "maxLength": 200
                },
                "use": {
                  "type": "string",
                  "maxLength": 40,
                  "description": "The component it places."
                },
                "data": {
                  "type": "string",
                  "maxLength": 200,
                  "description": "The content object a use reads from."
                },
                "slot": {
                  "type": "string",
                  "maxLength": 40,
                  "description": "The slot it goes into, or the one a <slot> offers."
                },
                "press": {
                  "type": "string",
                  "maxLength": 100,
                  "description": "What was pressed: a press name, prop:name, or {key} where the content gives it."
                },
                "text": {
                  "type": "string",
                  "maxLength": 60,
                  "description": "Literal text, cut to 60 characters."
                }
              }
            }
          },
          "classes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The classes its own <style> names."
          }
        }
      }
    },
    "patterns": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "name",
          "file",
          "elements"
        ],
        "properties": {
          "name": {
            "type": "string"
          },
          "file": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          },
          "elements": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "tag"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9_-]{1,32}$",
                  "description": "An element's data-id within its file."
                },
                "tag": {
                  "type": "string",
                  "maxLength": 40
                },
                "parent": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9_-]{1,32}$",
                  "description": "An element's data-id within its file."
                },
                "class": {
                  "type": "string",
                  "maxLength": 300
                },
                "key": {
                  "type": "string",
                  "maxLength": 200,
                  "description": "data-text, data-v or a data-bind key."
                },
                "each": {
                  "type": "string",
                  "maxLength": 200
                },
                "use": {
                  "type": "string",
                  "maxLength": 40,
                  "description": "The component it places."
                },
                "data": {
                  "type": "string",
                  "maxLength": 200,
                  "description": "The content object a use reads from."
                },
                "slot": {
                  "type": "string",
                  "maxLength": 40,
                  "description": "The slot it goes into, or the one a <slot> offers."
                },
                "press": {
                  "type": "string",
                  "maxLength": 100,
                  "description": "What was pressed: a press name, prop:name, or {key} where the content gives it."
                },
                "text": {
                  "type": "string",
                  "maxLength": 60,
                  "description": "Literal text, cut to 60 characters."
                }
              }
            }
          },
          "classes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The classes its own <style> names."
          }
        }
      },
      "description": "The patterns (patterns/), when there are any."
    },
    "layouts": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "name",
          "file",
          "elements"
        ],
        "properties": {
          "name": {
            "type": "string"
          },
          "file": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          },
          "elements": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "tag"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9_-]{1,32}$",
                  "description": "An element's data-id within its file."
                },
                "tag": {
                  "type": "string",
                  "maxLength": 40
                },
                "parent": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9_-]{1,32}$",
                  "description": "An element's data-id within its file."
                },
                "class": {
                  "type": "string",
                  "maxLength": 300
                },
                "key": {
                  "type": "string",
                  "maxLength": 200,
                  "description": "data-text, data-v or a data-bind key."
                },
                "each": {
                  "type": "string",
                  "maxLength": 200
                },
                "use": {
                  "type": "string",
                  "maxLength": 40,
                  "description": "The component it places."
                },
                "data": {
                  "type": "string",
                  "maxLength": 200,
                  "description": "The content object a use reads from."
                },
                "slot": {
                  "type": "string",
                  "maxLength": 40,
                  "description": "The slot it goes into, or the one a <slot> offers."
                },
                "press": {
                  "type": "string",
                  "maxLength": 100,
                  "description": "What was pressed: a press name, prop:name, or {key} where the content gives it."
                },
                "text": {
                  "type": "string",
                  "maxLength": 60,
                  "description": "Literal text, cut to 60 characters."
                }
              }
            }
          },
          "classes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The classes its own <style> names."
          }
        }
      },
      "description": "The page frames screens place with <ui-name>."
    },
    "styles": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "file",
          "classes"
        ],
        "properties": {
          "file": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120,
            "description": "A workspace path, such as screens/inbox.html."
          },
          "classes": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        }
      }
    },
    "tokens": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "all",
        "skins"
      ],
      "properties": {
        "all": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        },
        "skins": {
          "type": "object",
          "additionalProperties": {
            "type": "object",
            "additionalProperties": {
              "type": "string"
            }
          }
        }
      }
    },
    "motions": {
      "type": "array",
      "maxItems": 100,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "name",
          "used"
        ],
        "properties": {
          "name": {
            "type": "string",
            "maxLength": 200
          },
          "used": {
            "type": "array",
            "maxItems": 100,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "file",
                "line",
                "selector",
                "speeds"
              ],
              "properties": {
                "file": {
                  "type": "string",
                  "maxLength": 120
                },
                "line": {
                  "type": "integer",
                  "minimum": 1
                },
                "selector": {
                  "type": "string",
                  "maxLength": 200
                },
                "speeds": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  },
                  "description": "The times and easings the rule gives it: a token's name, else what is written."
                }
              }
            }
          }
        }
      },
      "description": "The motions styles/motion.css names, and the rules that use each."
    },
    "interactions": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "on",
        "screens"
      ],
      "description": "Where each press leads: the design's rules, then each screen's interactions.json by screen.",
      "properties": {
        "on": {
          "type": "object"
        },
        "screens": {
          "type": "object"
        }
      }
    },
    "flows": {
      "type": "array",
      "maxItems": 50,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "start",
          "link"
        ],
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "start": {
            "type": "string",
            "description": "A screen, or screen.state."
          },
          "goal": {
            "type": "string"
          },
          "link": {
            "type": "string",
            "description": "The address that plays it, also on a phone; signing in is needed."
          },
          "actor": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$",
            "description": "The id of one of actors."
          },
          "steps": {
            "type": "array",
            "minItems": 1,
            "maxItems": 30,
            "description": "What happens, in order: each a press's name, or { do, result } for another outcome.",
            "items": {
              "oneOf": [
                {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                },
                {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "do"
                  ],
                  "properties": {
                    "do": {
                      "type": "string",
                      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                    },
                    "result": {
                      "type": "string",
                      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                    }
                  }
                }
              ]
            }
          },
          "ends": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$",
            "description": "Where the steps arrive: a screen or screen.state."
          }
        }
      },
      "description": "The flows of flows.json."
    },
    "actors": {
      "type": "array",
      "maxItems": 10,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "start"
        ],
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "start": {
            "type": "string",
            "description": "A screen, or screen.state."
          },
          "sees": {
            "type": "array",
            "maxItems": 500,
            "uniqueItems": true,
            "items": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$"
            },
            "description": "What is drawn for them as it is: whole screens, or single states."
          },
          "instead": {
            "type": "object",
            "maxProperties": 500,
            "propertyNames": {
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$"
            },
            "additionalProperties": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}(\\.[a-z0-9][a-z0-9-]{0,39})?$"
            },
            "description": "Where an interaction or a flow's start leads to the key's place, this actor is taken to the value instead."
          }
        }
      },
      "description": "The actors of flows.json: who Play can be viewed as."
    },
    "unheld": {
      "type": "array",
      "maxItems": 20,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "file",
          "components",
          "repeated",
          "examples"
        ],
        "properties": {
          "file": {
            "type": "string",
            "maxLength": 120
          },
          "components": {
            "type": "integer",
            "minimum": 0,
            "description": "Its rules whose last part matches an element of a component."
          },
          "repeated": {
            "type": "integer",
            "minimum": 0,
            "description": "Its rules whose last part matches an element in a list's rows."
          },
          "examples": {
            "type": "array",
            "maxItems": 5,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "selector",
                "markup"
              ],
              "properties": {
                "selector": {
                  "type": "string",
                  "maxLength": 200
                },
                "markup": {
                  "type": "string",
                  "maxLength": 120,
                  "description": "A file holding an element it matches."
                }
              }
            }
          }
        }
      },
      "description": "Shared stylesheets that style what a component or a list's rows hold, which their own <style> does not."
    },
    "keys": {
      "type": "array",
      "items": {
        "type": "string"
      },
      "description": "Every content key in content.schema.json, dot separated; [] marks a list."
    },
    "editing": {
      "type": "array",
      "maxItems": 300,
      "items": {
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
            "description": "The credential that holds it: token:<id>, local or user:<id>."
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
      },
      "description": "The screens agents are editing now."
    }
  }
} as const;

export type DesignOutlineResponse = FromSchema<typeof designOutlineResponseSchema>;

export const checkDesignOutlineResponse: Check<DesignOutlineResponse> = /* @__PURE__ */ checker(designOutlineResponse);
