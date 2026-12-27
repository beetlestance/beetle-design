/* How to start a comment, where the first would stand: in the middle of an empty Comments tab. */
import { Message } from './Message.js';
import { PRESS_TO_COMMENT } from './words.js';

export const PressToComment = () => (
  <Message small>
    <p>{PRESS_TO_COMMENT}</p>
  </Message>
);
