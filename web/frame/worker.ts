import { listen } from './listen.js';
// The renderer alone runs in a srcdoc frame inside a fresh opaque page.
listen(undefined, '*');
