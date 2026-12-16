import { randomUUID } from "node:crypto";

/**
 * The most recent orders and custom requests, kept in the server's memory so
 * an open dashboard can ask "anything new?" every few seconds without
 * touching the database. Neon's free plan counts the hours the database is
 * awake, and a query every few seconds would keep it awake all day.
 *
 * `epoch` names this run of the server. A dashboard that last looked during
 * an earlier run (Render restarts the server after a deploy or a quiet spell)
 * is handed everything this run has seen, since it all came in after it
 * looked.
 */

export type Arrival = {
  kind: "order" | "custom";
  id: string;
  /** The order or custom request number. */
  number: number;
  name: string;
  /** null for a custom request, which has no price yet. */
  totalEgp: number | null;
};

export type PulseReading = { epoch: string; seq: number; arrivals: readonly Arrival[] };

type Entry = { seq: number; arrival: Arrival };

const KEEP = 20;

export function createPulse(epoch: string, keep: number = KEEP) {
  let seq = 0;
  let recent: readonly Entry[] = [];

  return {
    record(arrival: Arrival): void {
      seq += 1;
      recent = [...recent, { seq, arrival: Object.freeze({ ...arrival }) }].slice(-keep);
    },

    /** Where a dashboard rendered now should start counting from. */
    cursor(): { epoch: string; seq: number } {
      return { epoch, seq };
    },

    /** What came in after `seenSeq` in run `seenEpoch`; null means "never looked". */
    since(seenEpoch: string | null, seenSeq: number): PulseReading {
      const fresh =
        seenEpoch === null ? [] : seenEpoch === epoch ? recent.filter((entry) => entry.seq > seenSeq) : recent;
      return { epoch, seq, arrivals: Object.freeze(fresh.map((entry) => entry.arrival)) };
    },
  };
}

export type Pulse = ReturnType<typeof createPulse>;

// On globalThis, because Next can load this file more than once (the order
// route and the dashboard's route are bundled separately), and each copy
// would otherwise keep a record of its own.
const holder = globalThis as unknown as { shaymaasPulse?: Pulse };

export function pulse(): Pulse {
  holder.shaymaasPulse ??= createPulse(randomUUID());
  return holder.shaymaasPulse;
}
