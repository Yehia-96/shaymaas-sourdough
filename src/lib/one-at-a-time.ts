/** Thrown, without running the task, when a queue is already at its limit. */
export class QueueFullError extends Error {
  constructor() {
    super("Too many tasks are already waiting");
    this.name = "QueueFullError";
  }
}

/**
 * A queue that runs async tasks one after another, in the order they were
 * added. Each call to `oneAtATime()` makes a separate queue.
 *
 * A failed task passes its error back to its caller and the queue carries on
 * with the next one. With a `limit`, a task added while that many are already
 * queued or running is refused with QueueFullError instead of waiting.
 */
export function oneAtATime({ limit = Number.POSITIVE_INFINITY } = {}) {
  let last: Promise<unknown> = Promise.resolve();
  let queued = 0;
  const finished = () => {
    queued -= 1;
  };

  return function run<T>(task: () => Promise<T>): Promise<T> {
    if (queued >= limit) return Promise.reject(new QueueFullError());
    queued += 1;
    const result = last.then(task, task);
    last = result.then(finished, finished);
    return result;
  };
}
