import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The browser's own pop-ups (confirm, alert, prompt) aren't shown everywhere:
 * in-app browsers on phones, and a site the browser was told to stop
 * prompting for, answer them on their own. A delete behind confirm() then
 * never happened, with nothing on screen to say why. The admin asks in the
 * page instead (components/admin/ConfirmDialog.tsx).
 */

const SRC = join(__dirname, "..", "..", "src");
// A call through window (or globalThis, self), or a bare call. Not a method of
// something else (dialog.confirm(), onConfirm()) or a function being declared.
const NATIVE_DIALOG =
  /\b(?:window|globalThis|self)\.(?:confirm|alert|prompt)\s*\(|(?<![\w.$]|function\s+)(?:confirm|alert|prompt)\s*\(/;

/** Code only: comments may well mention these, to say why they aren't used. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

const callsNativeDialog = (source: string) => NATIVE_DIALOG.test(withoutComments(source));

function sourceFiles(): string[] {
  return readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(?:ts|tsx)$/.test(file))
    .map((file) => join(SRC, file));
}

test("the site never relies on the browser's own confirm, alert or prompt boxes", () => {
  const files = sourceFiles();
  assert.ok(files.length > 50, `expected to scan the whole of src/, found ${files.length} files`);
  const offenders = files.filter((file) => callsNativeDialog(readFileSync(file, "utf8")));
  assert.deepEqual(offenders, []);
});

test("the check recognises the calls it's there to catch", () => {
  assert.ok(NATIVE_DIALOG.test('if (!window.confirm("Delete this photo?")) return;'));
  assert.ok(NATIVE_DIALOG.test("alert(`Saved`)"));
  assert.ok(NATIVE_DIALOG.test("if (confirm(question)) remove();"));
  assert.ok(!NATIVE_DIALOG.test('<div role="alert">'));
  assert.ok(!NATIVE_DIALOG.test("onConfirm();"));
  assert.ok(!NATIVE_DIALOG.test("confirmDelete();"));
  assert.ok(!NATIVE_DIALOG.test("function confirm(photo) {"));
});

test("a comment that mentions one isn't a call, but code after a comment still is", () => {
  assert.ok(!callsNativeDialog("// Not the browser's own confirm() box: some never show it."));
  assert.ok(!callsNativeDialog("/**\n * Not window.confirm(): it can be blocked.\n */"));
  assert.ok(callsNativeDialog('// A note.\nif (!window.confirm("Sure?")) return;'));
});

test("the check catches the photo editor as it was before the fix", () => {
  const before = 'if (intent === "delete" && !window.confirm("Delete this photo? It disappears from the website straight away.")) {';
  assert.ok(callsNativeDialog(before));
});
