import { test } from "node:test";
import assert from "node:assert/strict";
import { QueueFullError, oneAtATime } from "../../src/lib/one-at-a-time";

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

test("oneAtATime runs queued tasks one after another, in order", async () => {
  const run = oneAtATime();
  const events: string[] = [];
  const task = (name: string) => async () => {
    events.push(`start ${name}`);
    await tick();
    events.push(`end ${name}`);
    return name;
  };

  const results = await Promise.all([run(task("a")), run(task("b")), run(task("c"))]);

  assert.deepEqual(results, ["a", "b", "c"]);
  assert.deepEqual(events, ["start a", "end a", "start b", "end b", "start c", "end c"]);
});

test("oneAtATime keeps going after a task fails, and passes the failure back", async () => {
  const run = oneAtATime();
  const failing = run(async () => {
    await tick();
    throw new Error("boom");
  });
  const next = run(async () => "still runs");

  await assert.rejects(failing, /boom/);
  assert.equal(await next, "still runs");
});

test("separate queues don't wait for each other", async () => {
  const first = oneAtATime();
  const second = oneAtATime();
  const events: string[] = [];

  const slow = first(async () => {
    events.push("slow start");
    await tick();
    await tick();
    events.push("slow end");
  });
  const quick = second(async () => {
    events.push("quick");
  });
  await Promise.all([slow, quick]);

  assert.deepEqual(events, ["slow start", "quick", "slow end"]);
});

test("with a limit, extra tasks are refused straight away instead of piling up", async () => {
  const run = oneAtATime({ limit: 2 });
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  const first = run(() => gate.then(() => "first"));
  const second = run(async () => "second");
  await assert.rejects(run(async () => "third"), QueueFullError);

  release();
  assert.deepEqual(await Promise.all([first, second]), ["first", "second"]);
  assert.equal(await run(async () => "fourth"), "fourth", "room again once the queue has drained");
});
