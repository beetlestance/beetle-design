// Generated from contracts/schemas/design-review-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designReviewResponse } from './design-review-response.validator.js';

export const designReviewResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-review-response.schema.json",
  "title": "DesignReviewResponse",
  "description": "A design’s comments (oldest first), decisions and sorted content breaks, the status of each screen and state (of the whole review, on every page), the comments whose place is not in the head version, and each actor they name as a display name and kind. Never an email. With `limit` or `cursor`, comments and decisions are one page of a single sequence: comments not resolved (oldest first), resolved comments, then decisions by screen and state.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "comments",
    "decisions",
    "sorted",
    "statuses",
    "stateStatuses",
    "gone",
    "you",
    "people",
    "lapsed",
    "lapsedStates",
    "parts",
    "partChanges",
    "mixedChanges",
    "interactions"
  ],
  "properties": {
    "comments": {
      "type": "array",
      "maxItems": 50000,
      "items": {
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
      }
    },
    "decisions": {
      "type": "array",
      "maxItems": 200000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "screen",
          "decision",
          "version",
          "decidedAt",
          "decidedBy"
        ],
        "properties": {
          "screen": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "state": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$",
            "description": "The one state decided; without it, the whole screen: the states it had at the version."
          },
          "decision": {
            "enum": [
              "approved",
              "changes"
            ]
          },
          "version": {
            "type": "string",
            "pattern": "^[0-9a-f]{32}$"
          },
          "comment": {
            "type": "string",
            "pattern": "^c[0-9a-f]{12}$"
          },
          "decidedAt": {
            "type": "string",
            "format": "date-time"
          },
          "decidedBy": {
            "type": "string",
            "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
          }
        }
      }
    },
    "total": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "comments",
        "decisions"
      ],
      "description": "Only on a page: how many comments and decisions all pages hold.",
      "properties": {
        "comments": {
          "type": "integer",
          "minimum": 0
        },
        "decisions": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "next": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "pattern": "^[A-Za-z0-9_-]{1,400}$"
        }
      ],
      "description": "Only on a page: the cursor of the following one, or null on the last."
    },
    "sorted": {
      "type": "array",
      "maxItems": 5000,
      "description": "Content values that break a screen, each sorted into bug, expected or never.",
      "items": {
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
      }
    },
    "statuses": {
      "type": "object",
      "maxProperties": 1000,
      "description": "By screen id, for the screens of the head version: approved (every state is), changes (requested), fixed (check it) or undecided.",
      "propertyNames": {
        "type": "string",
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "additionalProperties": {
        "enum": [
          "approved",
          "changes",
          "fixed",
          "undecided"
        ]
      }
    },
    "stateStatuses": {
      "type": "object",
      "maxProperties": 1000,
      "description": "By screen id and then state id: each state's status, from its own decision and comments.",
      "propertyNames": {
        "type": "string",
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "additionalProperties": {
        "type": "object",
        "maxProperties": 1000,
        "propertyNames": {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
        },
        "additionalProperties": {
          "enum": [
            "approved",
            "changes",
            "fixed",
            "undecided"
          ]
        }
      }
    },
    "gone": {
      "type": "array",
      "maxItems": 50000,
      "description": "Comments whose screen or element is not in the head version, so no screen there shows them. On a page, those of its comments.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "comment",
          "missing"
        ],
        "properties": {
          "comment": {
            "type": "string",
            "pattern": "^c[0-9a-f]{12}$"
          },
          "missing": {
            "enum": [
              "screen",
              "element"
            ]
          }
        }
      }
    },
    "you": {
      "type": "string",
      "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$",
      "description": "The actor reading: only its own open comments may be edited or deleted."
    },
    "people": {
      "type": "object",
      "maxProperties": 10000,
      "propertyNames": {
        "type": "string",
        "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
      },
      "additionalProperties": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "name",
          "kind"
        ],
        "properties": {
          "name": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120
          },
          "kind": {
            "enum": [
              "owner",
              "member",
              "local",
              "agent",
              "former"
            ]
          }
        }
      }
    },
    "lapsed": {
      "type": "array",
      "items": {
        "type": "string"
      },
      "description": "The screens with a state in lapsedStates."
    },
    "lapsedStates": {
      "type": "object",
      "maxProperties": 1000,
      "description": "By screen id, the states approved at an earlier version that look different now, or are not yet known to look the same: their approval does not carry.",
      "additionalProperties": {
        "type": "array",
        "maxItems": 1000,
        "items": {
          "type": "string"
        }
      }
    },
    "parts": {
      "type": "array",
      "maxItems": 2000,
      "description": "Every component and Stylesheet page of the version on view, with where it stands. A direction has none.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "kind",
          "name",
          "status"
        ],
        "properties": {
          "kind": {
            "enum": [
              "component",
              "page"
            ]
          },
          "name": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "status": {
            "enum": [
              "approved",
              "changes",
              "fixed",
              "undecided"
            ]
          },
          "approval": {
            "description": "Its approval, also one that no longer holds.",
            "type": "object",
            "additionalProperties": false,
            "required": [
              "version",
              "decidedAt",
              "decidedBy"
            ],
            "properties": {
              "version": {
                "type": "string",
                "pattern": "^[0-9a-f]{32}$"
              },
              "decidedAt": {
                "type": "string",
                "format": "date-time"
              },
              "decidedBy": {
                "type": "string",
                "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
              },
              "alone": {
                "type": "boolean",
                "description": "Approved by itself: it settles no state."
              }
            }
          },
          "changed": {
            "type": "array",
            "maxItems": 2000,
            "items": {
              "type": "string"
            },
            "description": "The files or tokens that differ from what was approved: the approval then does not hold."
          }
        }
      }
    },
    "interactions": {
      "type": "array",
      "maxItems": 20000,
      "description": "The interactions of the version on view that have an approval; one not listed is not approved. A direction has none.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "name",
          "approval"
        ],
        "properties": {
          "name": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}\\.[a-z0-9][a-z0-9-]{0,39}\\.[a-z0-9][a-z0-9-]{0,39}$"
          },
          "approval": {
            "description": "Its approval, also one that no longer holds.",
            "type": "object",
            "additionalProperties": false,
            "required": [
              "version",
              "decidedAt",
              "decidedBy"
            ],
            "properties": {
              "version": {
                "type": "string",
                "pattern": "^[0-9a-f]{32}$"
              },
              "decidedAt": {
                "type": "string",
                "format": "date-time"
              },
              "decidedBy": {
                "type": "string",
                "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
              }
            }
          },
          "changed": {
            "type": "boolean",
            "description": "Where it leads or its motion differs from what was approved: the approval then does not hold."
          }
        }
      }
    },
    "partChanges": {
      "type": "array",
      "maxItems": 200000,
      "description": "States approved at an earlier version that look different only because of components or pages. With nothing in needs the approval holds; they are still changed.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "screen",
          "state",
          "by",
          "needs"
        ],
        "properties": {
          "screen": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "state": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "by": {
            "type": "array",
            "maxItems": 2000,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "kind",
                "name"
              ],
              "properties": {
                "kind": {
                  "enum": [
                    "component",
                    "page"
                  ]
                },
                "name": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                }
              }
            },
            "description": "What changed them."
          },
          "needs": {
            "type": "array",
            "maxItems": 2000,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "kind",
                "name"
              ],
              "properties": {
                "kind": {
                  "enum": [
                    "component",
                    "page"
                  ]
                },
                "name": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                }
              }
            },
            "description": "Those of them not approved as they are: approving them all makes the state's approval hold."
          }
        }
      }
    },
    "mixedChanges": {
      "type": "array",
      "maxItems": 20000,
      "description": "States approved at an earlier version, not in partChanges, on a screen that draws components or pages changed since: something else changed there too, so each needs an approval of its own.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "screen",
          "states",
          "by",
          "beside"
        ],
        "properties": {
          "screen": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "states": {
            "type": "array",
            "maxItems": 2000,
            "items": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            }
          },
          "by": {
            "type": "array",
            "maxItems": 2000,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "kind",
                "name"
              ],
              "properties": {
                "kind": {
                  "enum": [
                    "component",
                    "page"
                  ]
                },
                "name": {
                  "type": "string",
                  "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
                }
              }
            },
            "description": "The components and pages of the version, changed since, that the screen draws."
          },
          "beside": {
            "type": "array",
            "maxItems": 7,
            "items": {
              "enum": [
                "styles",
                "markup",
                "pieces",
                "removed",
                "content",
                "design",
                "states"
              ]
            },
            "description": "What else changed: shared styles, the screen's own markup, private pieces, components that are gone, content, themes or sizes, or the screen's entry in states.json."
          }
        }
      }
    }
  }
} as const;

export type DesignReviewResponse = FromSchema<typeof designReviewResponseSchema>;

export const checkDesignReviewResponse: Check<DesignReviewResponse> = /* @__PURE__ */ checker(designReviewResponse);
