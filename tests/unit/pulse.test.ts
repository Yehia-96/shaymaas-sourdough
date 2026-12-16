import { test } from "node:test";
import assert from "node:assert/strict";
import { createPulse, type Arrival } from "../../src/lib/pulse";

const order = (number: number): Arrival => ({
  kind: "order",
  id: `id-${number}`,
  number,
  name: "Nour Abdelrahman",
  totalEgp: 480,
});

test("a dashboard that has seen everything gets nothing new", () => {
  const pulse = createPulse("run-1");
  pulse.record(order(1001));
  assert.deepEqual(pulse.since("run-1", 1), { epoch: "run-1", seq: 1, arrivals: [] });
});

test("orders that came in since the dashboard last looked are handed over, oldest first", () => {
  const pulse = createPulse("run-1");
  const { seq } = pulse.cursor();
  pulse.record(order(1001));
  pulse.record(order(1002));
  const reading = pulse.since("run-1", seq);
  assert.equal(reading.seq, 2);
  assert.deepEqual(
    reading.arrivals.map((a) => a.number),
    [1001, 1002],
  );
  assert.deepEqual(pulse.since("run-1", 1).arrivals.map((a) => a.number), [1002]);
});

test("after the server restarts, everything it has seen is new to an open dashboard", () => {
  const pulse = createPulse("run-2");
  pulse.record(order(1003));
  assert.deepEqual(pulse.since("run-1", 7), { epoch: "run-2", seq: 1, arrivals: [order(1003)] });
});

test("a dashboard that hasn't looked before starts from now", () => {
  const pulse = createPulse("run-1");
  pulse.record(order(1001));
  assert.deepEqual(pulse.since(null, 0), { epoch: "run-1", seq: 1, arrivals: [] });
});

test("a count from the future gives nothing rather than repeating old orders", () => {
  const pulse = createPulse("run-1");
  pulse.record(order(1001));
  assert.deepEqual(pulse.since("run-1", 99).arrivals, []);
});

test("only the most recent arrivals are kept", () => {
  const pulse = createPulse("run-1", 3);
  for (let n = 1001; n <= 1006; n += 1) pulse.record(order(n));
  assert.deepEqual(
    pulse.since("run-1", 0).arrivals.map((a) => a.number),
    [1004, 1005, 1006],
  );
  assert.equal(pulse.cursor().seq, 6);
});

test("what's handed out can't change what's recorded", () => {
  const pulse = createPulse("run-1");
  pulse.record(order(1001));
  const first = pulse.since("run-1", 0).arrivals;
  assert.throws(() => (first as Arrival[]).push(order(9999)));
  assert.equal(pulse.since("run-1", 0).arrivals.length, 1);
});
