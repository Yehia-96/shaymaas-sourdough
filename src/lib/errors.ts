const MAX_LENGTH = 500;

/** Line breaks and other control characters: in a log, they could fake extra lines. */
const CONTROL_CHARACTERS = /[\u{0}-\u{1f}\u{7f}-\u{9f}\u{2028}\u{2029}]+/gu;

/**
 * A one-line description of an unexpected error, for the server log: its
 * name, the database's error code when there is one, and the start of the
 * message.
 *
 * Not the error itself: a failed query's message can quote the query's
 * arguments, which for a photo upload means every byte of the photo. And
 * since a message can contain text someone typed, it's kept to one line.
 */
export function describeError(error: unknown): string {
  const text = error instanceof Error ? `${error.name}${codeOf(error)}: ${error.message}` : String(error);
  const line = text.replace(CONTROL_CHARACTERS, " ").trim();
  return line.length > MAX_LENGTH ? `${line.slice(0, MAX_LENGTH)}…` : line;
}

function codeOf(error: Error): string {
  return "code" in error && typeof error.code === "string" ? ` [${error.code}]` : "";
}
