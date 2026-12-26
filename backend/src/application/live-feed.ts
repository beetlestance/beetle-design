/* Who is listening for changes to which project, and what they are told (docs/system/services.md#live-updates).
   In this process's memory: one backend instance per installation (decision 026). */
import type { LiveChange } from '@beetle-design/contracts';

export type Hear = (changes: readonly LiveChange[]) => void;

/** Changes made together are said together. */
const TOGETHER_MS = 100;
/** A browser keeps a comparison every few seconds, and each is a new review answer: they are said
    this far apart, and once more when they stop. */
const COMPARED_EVERY_MS = 15_000;
const COMPARED_QUIET_MS = 5_000;

interface Room {
  listeners: Set<Hear>;
  pending: Set<LiveChange>;
  soon?: NodeJS.Timeout | undefined;
  quiet?: NodeJS.Timeout | undefined;
  comparedAt: number;
}

const later = (run: () => void, ms: number) => {
  const timer = setTimeout(run, ms);
  timer.unref();
  return timer;
};

function flush(room: Room) {
  room.soon = undefined;
  const changes = [...room.pending];
  room.pending.clear();
  for (const hear of room.listeners) hear(changes);
}

function say(room: Room, change: LiveChange) {
  room.pending.add(change);
  room.soon ??= later(() => flush(room), TOGETHER_MS);
}

function compared(room: Room) {
  clearTimeout(room.quiet);
  const tell = () => {
    clearTimeout(room.quiet);
    room.comparedAt = Date.now();
    say(room, 'comparisons');
  };
  if (Date.now() - room.comparedAt >= COMPARED_EVERY_MS) tell();
  else room.quiet = later(tell, COMPARED_QUIET_MS);
}

export function liveFeed() {
  const rooms = new Map<string, Room>();
  return {
    /** Says that something of the project changed. Call it only once the change is stored. */
    publish(project: string, ...changes: LiveChange[]) {
      const room = rooms.get(project);
      if (!room) return;
      for (const change of changes)
        if (change === 'comparisons') compared(room);
        else say(room, change);
    },
    listen(project: string, hear: Hear): () => void {
      const room = rooms.get(project) ?? { listeners: new Set(), pending: new Set(), comparedAt: 0 };
      rooms.set(project, room);
      room.listeners.add(hear);
      return () => {
        room.listeners.delete(hear);
        if (room.listeners.size > 0) return;
        clearTimeout(room.soon);
        clearTimeout(room.quiet);
        rooms.delete(project);
      };
    },
  };
}

export type LiveFeed = ReturnType<typeof liveFeed>;
