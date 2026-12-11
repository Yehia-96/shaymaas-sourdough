import { test } from "node:test";
import assert from "node:assert/strict";
import { cliDatabaseUrl } from "../../src/lib/database-url";

const POOLED = "postgresql://shop:npg_AbC123dEf@ep-cool-darkness-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
const DIRECT = "postgresql://shop:npg_AbC123dEf@ep-cool-darkness-123456.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";

test("a Neon pooled address becomes the direct one, with everything else kept", () => {
  assert.equal(cliDatabaseUrl({ DATABASE_URL: POOLED }), DIRECT);
});

test("newer Neon hostnames, with a cell in them, lose only the pooler suffix", () => {
  const pooled = "postgresql://shop:secret@ep-quiet-field-a1b2c3d4-pooler.c-6.eu-central-1.aws.neon.tech/neondb?sslmode=require";
  assert.equal(
    cliDatabaseUrl({ DATABASE_URL: pooled }),
    "postgresql://shop:secret@ep-quiet-field-a1b2c3d4.c-6.eu-central-1.aws.neon.tech/neondb?sslmode=require",
  );
});

test("an address that isn't a pooler is used as it is", () => {
  const local = "postgres://postgres:postgres@localhost:51217/template1?sslmode=disable&connection_limit=1";
  assert.equal(cliDatabaseUrl({ DATABASE_URL: local }), local);
});

test("only Neon's hosts are rewritten, not another host whose name ends in -pooler", () => {
  const elsewhere = "postgresql://app:secret@db-pooler.internal:5432/app";
  assert.equal(cliDatabaseUrl({ DATABASE_URL: elsewhere }), elsewhere);
});

test("a Neon hostname in capitals still loses its pooler suffix", () => {
  const shouting = "postgresql://shop:secret@EP-COOL-DARKNESS-123456-POOLER.US-EAST-2.AWS.NEON.TECH/neondb";
  assert.equal(
    cliDatabaseUrl({ DATABASE_URL: shouting }),
    "postgresql://shop:secret@EP-COOL-DARKNESS-123456.US-EAST-2.AWS.NEON.TECH/neondb",
  );
});

test("escaped characters in the password come through the rewrite unchanged", () => {
  const escaped = "postgresql://shop:p%40ss%2Fw0rd%3F@ep-cool-darkness-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";
  assert.equal(
    cliDatabaseUrl({ DATABASE_URL: escaped }),
    "postgresql://shop:p%40ss%2Fw0rd%3F@ep-cool-darkness-123456.us-east-2.aws.neon.tech/neondb?sslmode=require",
  );
});

test("only the hostname changes, even if the password happens to contain -pooler.", () => {
  const tricky = "postgresql://shop:a-pooler.b@ep-cool-darkness-123456-pooler.us-east-2.aws.neon.tech:5432/neondb";
  assert.equal(
    cliDatabaseUrl({ DATABASE_URL: tricky }),
    "postgresql://shop:a-pooler.b@ep-cool-darkness-123456.us-east-2.aws.neon.tech:5432/neondb",
  );
});

test("a direct address given outright wins, under either of its usual names", () => {
  assert.equal(cliDatabaseUrl({ DATABASE_URL: POOLED, DIRECT_URL: "postgresql://a@b/c" }), "postgresql://a@b/c");
  assert.equal(cliDatabaseUrl({ DATABASE_URL: POOLED, DATABASE_URL_UNPOOLED: "postgresql://d@e/f" }), "postgresql://d@e/f");
});

test("a blank override is ignored rather than used", () => {
  assert.equal(cliDatabaseUrl({ DATABASE_URL: POOLED, DIRECT_URL: "  " }), DIRECT);
});

test("with no address at all there is nothing to pick", () => {
  assert.equal(cliDatabaseUrl({}), undefined);
});

test("something that isn't a URL is passed through for Prisma to report", () => {
  assert.equal(cliDatabaseUrl({ DATABASE_URL: "not a url" }), "not a url");
});
