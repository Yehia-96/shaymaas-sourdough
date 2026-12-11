import { test } from "node:test";
import assert from "node:assert/strict";
import { describeError } from "../../src/lib/errors";

test("an error is summed up by its name and message", () => {
  assert.equal(describeError(new TypeError("boom")), "TypeError: boom");
});

test("a database error keeps its code, which says what went wrong", () => {
  const error = Object.assign(new Error("Unique constraint failed on the fields: (`slug`)"), {
    name: "PrismaClientKnownRequestError",
    code: "P2002",
  });
  assert.equal(describeError(error), "PrismaClientKnownRequestError [P2002]: Unique constraint failed on the fields: (`slug`)");
});

test("a long message is cut short, so a failed query can't dump a whole photo into the log", () => {
  const error = new Error(`Invalid invocation: { data: Uint8Array(400000) [ ${"255, ".repeat(100_000)}] }`);
  const line = describeError(error);
  assert.ok(line.length <= 520, `got ${line.length} characters`);
  assert.ok(line.endsWith("…"));
});

test("line breaks in a message can't start a fake log line", () => {
  const error = new Error("Invalid value\n2026-12-11 Admin signed in\r\tfrom 1.2.3.4 done");
  assert.equal(describeError(error), "Error: Invalid value 2026-12-11 Admin signed in from 1.2.3.4 done");
});

test("things thrown that aren't errors are still described", () => {
  assert.equal(describeError("plain text"), "plain text");
  assert.equal(describeError(undefined), "undefined");
});
