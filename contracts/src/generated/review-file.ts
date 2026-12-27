// Generated from contracts/schemas/review-file.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { reviewFile } from './review-file.validator.js';

export const reviewFileSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/review-file.schema.json",
  "title": "ReviewFile",
  "description": "review.json: a project's review decisions and comments, keyed by case id. Fields set by the installation (at, by, resolvedAt, resolvedBy, reopenedAt, reopenedBy, decidedAt, decidedBy, decidedOn, people, statuses, lapsed, you, and at and by in a history) may be left out when writing; the installation fills them for every new or changed item.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version",
    "product",
    "cases"
  ],
  "properties": {
    "version": {
      "const": 2
    },
    "product": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "cases": {
      "type": "object",
      "maxProperties": 20000,
      "propertyNames": {
        "$ref": "#/$defs/id"
      },
      "additionalProperties": {
        "$ref": "#/$defs/case"
      }
    },
    "people": {
      "description": "Set by the installation when it answers: each actor the review names, as a display name and kind. Never an email. Ignored when written.",
      "type": "object",
      "maxProperties": 10000,
      "propertyNames": {
        "$ref": "#/$defs/actor"
      },
      "additionalProperties": {
        "$ref": "#/$defs/person"
      }
    },
    "statuses": {
      "description": "Set by the installation when it answers: each case's status (a case not listed is undecided). Ignored when written.",
      "type": "object",
      "maxProperties": 20000,
      "propertyNames": {
        "$ref": "#/$defs/id"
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
    "lapsed": {
      "description": "Set by the installation when it answers: approved cases whose approval does not hold at the revision asked through, because of how their screenshots look there. changed: a screenshot differs, was added or was removed. comparing: not yet compared. approve-again: cannot be compared. shots names them. Ignored when written.",
      "type": "object",
      "maxProperties": 20000,
      "propertyNames": {
        "$ref": "#/$defs/id"
      },
      "additionalProperties": {
        "$ref": "#/$defs/lapse"
      }
    },
    "you": {
      "description": "Set by the installation when it answers: the actor reading. Ignored when written.",
      "$ref": "#/$defs/actor"
    }
  },
  "$defs": {
    "id": {
      "type": "string",
      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$"
    },
    "lapse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "reason",
        "shots"
      ],
      "properties": {
        "reason": {
          "enum": [
            "changed",
            "comparing",
            "approve-again"
          ]
        },
        "shots": {
          "type": "array",
          "maxItems": 40000,
          "items": {
            "$ref": "#/$defs/id"
          }
        }
      }
    },
    "revision": {
      "description": "An installation revision id. The bundle's own revision label is looked up from it.",
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "label": {
      "description": "A revision as a client names it: the bundle's revision label or the installation's revision id.",
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "sha256": {
      "type": "string",
      "pattern": "^[0-9a-f]{64}$"
    },
    "actor": {
      "description": "Who made the change, set by the installation: user:<id> for a signed-in account (16 hex digits of the SHA-256 of its issuer and subject), local for a local installation's browser session, token:<id> for a personal access token (token:push before tokens), and admin (before identities) for the installation's owner.",
      "type": "string",
      "pattern": "^(admin|local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
    },
    "person": {
      "description": "An actor as people see it. kind is owner (the installation's owner, or admin), local (Owner on a local installation), agent (a token) or former (an account that is not the owner).",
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
    },
    "at": {
      "description": "Set by the installation.",
      "type": "string",
      "format": "date-time"
    },
    "case": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "comments"
      ],
      "properties": {
        "decision": {
          "description": "changes is only read, from reviews written before 0.32.0: it counts for nothing and writing it is refused.",
          "enum": [
            "approved",
            "changes"
          ]
        },
        "decidedAt": {
          "$ref": "#/$defs/at"
        },
        "decidedBy": {
          "$ref": "#/$defs/actor"
        },
        "decidedOn": {
          "$ref": "#/$defs/decidedOn"
        },
        "comments": {
          "type": "array",
          "maxItems": 50000,
          "items": {
            "$ref": "#/$defs/comment"
          }
        }
      },
      "dependentRequired": {
        "decidedAt": [
          "decision"
        ],
        "decidedBy": [
          "decision"
        ],
        "decidedOn": [
          "decision"
        ]
      }
    },
    "decidedOn": {
      "description": "The revision a decision was made on and the case's shots in it (shot id to SHA-256). Set by the installation from that revision's manifest; a reviewer may name another revision to decide on again.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "revision"
      ],
      "properties": {
        "revision": {
          "$ref": "#/$defs/revision"
        },
        "shots": {
          "type": "object",
          "maxProperties": 20000,
          "propertyNames": {
            "$ref": "#/$defs/id"
          },
          "additionalProperties": {
            "$ref": "#/$defs/sha256"
          }
        }
      }
    },
    "step": {
      "description": "One step of a comment's history. The installation writes fixed and resolved ones and stamps at and by. A writer adds a reply as { kind: replied, text } at the end, and with a reopening may add { kind: reopened, text } to say what is still wrong. While the comment is not resolved, a writer may also change the text of a replied or reopened step they wrote, and nothing else of it.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "kind"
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
        "at": {
          "$ref": "#/$defs/at"
        },
        "by": {
          "$ref": "#/$defs/actor"
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 4000
        },
        "revision": {
          "$ref": "#/$defs/revision"
        }
      }
    },
    "comment": {
      "description": "Exactly what the reviewer saw (revision id, shot, sha256) and said. fixed needs a resolution; open has none; only a resolved comment has resolvedAt and resolvedBy. A comment its author resolved while open has no resolution.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "revision",
        "shot",
        "sha256",
        "text",
        "status"
      ],
      "properties": {
        "id": {
          "$ref": "#/$defs/id"
        },
        "at": {
          "$ref": "#/$defs/at"
        },
        "by": {
          "$ref": "#/$defs/actor"
        },
        "revision": {
          "$ref": "#/$defs/revision"
        },
        "shot": {
          "$ref": "#/$defs/id"
        },
        "sha256": {
          "$ref": "#/$defs/sha256"
        },
        "pin": {
          "description": "A point in screenshot pixels.",
          "type": "object",
          "additionalProperties": false,
          "required": [
            "x",
            "y"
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
            }
          }
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 4000
        },
        "history": {
          "description": "What was done with the comment since it was made, oldest first. Send it back as read, or leave it out; only new replies and a reopening's words are added to it.",
          "type": "array",
          "maxItems": 200,
          "items": {
            "$ref": "#/$defs/step"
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
        "resolution": {
          "$ref": "#/$defs/resolution"
        },
        "reopenedAt": {
          "$ref": "#/$defs/at"
        },
        "reopenedBy": {
          "$ref": "#/$defs/actor"
        },
        "resolvedAt": {
          "$ref": "#/$defs/at"
        },
        "resolvedBy": {
          "$ref": "#/$defs/actor"
        }
      },
      "allOf": [
        {
          "if": {
            "properties": {
              "status": {
                "const": "fixed"
              }
            }
          },
          "then": {
            "properties": {
              "resolution": true
            },
            "required": [
              "resolution"
            ]
          }
        },
        {
          "if": {
            "properties": {
              "status": {
                "const": "open"
              }
            }
          },
          "then": {
            "properties": {
              "resolution": false
            }
          }
        },
        {
          "if": {
            "properties": {
              "status": {
                "enum": [
                  "open",
                  "fixed",
                  "reopened"
                ]
              }
            }
          },
          "then": {
            "properties": {
              "resolvedAt": false,
              "resolvedBy": false
            }
          }
        }
      ]
    },
    "resolution": {
      "description": "Set by the agent: the revision with the fix and a one-line note. The agent may name the revision by its label or id; the installation stores the id of the newest revision of the project with that label, and refuses a label no revision has. The label is looked up from the id.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "revision",
        "note"
      ],
      "properties": {
        "revision": {
          "$ref": "#/$defs/label",
          "description": "Written as a label or id; stored as the installation's revision id (32 hex)."
        },
        "note": {
          "type": "string",
          "minLength": 1,
          "maxLength": 500,
          "pattern": "^[^\\r\\n]*$"
        },
        "at": {
          "$ref": "#/$defs/at"
        },
        "by": {
          "$ref": "#/$defs/actor"
        }
      }
    }
  }
} as const;

export type ReviewFile = FromSchema<typeof reviewFileSchema>;

export const checkReviewFile: Check<ReviewFile> = /* @__PURE__ */ checker(reviewFile);
