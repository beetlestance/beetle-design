/* The commands on a design's comments (commands.ts lists them with every other). */
import {
  designCommentEditRequestSchema,
  designCommentRequestSchema,
  designFixRequestSchema,
  designReopenRequestSchema,
  designReplyEditRequestSchema,
  designReplyRequestSchema,
} from '@beetle-design/contracts';
import type { Command } from './commands.js';

export const commentCommands: readonly Command[] = [
  {
    words: 'design comment',
    operation: 'addDesignComment',
    body: designCommentRequestSchema,
    query: ['direction'],
    about: 'Comments on an element, or with component or style in the body, on a component or the Stylesheet',
  },
  {
    words: 'design fixed',
    operation: 'fixDesignComment',
    args: ['id'],
    body: designFixRequestSchema,
    query: ['direction'],
    about: 'Marks a comment fixed',
  },
  {
    words: 'design resolve',
    operation: 'resolveDesignComment',
    args: ['id'],
    query: ['direction'],
    about: 'Resolves a fixed comment, or your own open one',
  },
  {
    words: 'design reopen',
    operation: 'reopenDesignComment',
    args: ['id'],
    body: designReopenRequestSchema,
    query: ['direction'],
    about: 'Reopens a comment, with --text saying what is still wrong',
  },
  {
    words: 'design reply',
    operation: 'replyDesignComment',
    args: ['id'],
    body: designReplyRequestSchema,
    query: ['direction'],
    about: 'Replies to a comment',
  },
  {
    words: 'design reply-edit',
    operation: 'editDesignReply',
    args: ['id'],
    body: designReplyEditRequestSchema,
    query: ['direction'],
    about: 'Rewrites your own reply, named by the --kind and --at of its history step',
  },
  {
    words: 'design comment-edit',
    operation: 'editDesignComment',
    args: ['id'],
    body: designCommentEditRequestSchema,
    query: ['direction'],
    about: 'Rewrites your own open comment',
  },
  {
    words: 'design comment-delete',
    operation: 'deleteDesignComment',
    args: ['id'],
    query: ['direction'],
    about: 'Deletes your own open comment',
  },
];
