import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseSocialProfile,
  socialProfileUrl,
  socialProfileLabel,
  socialLinks,
  type SocialPlatform,
} from "../../src/lib/socials";

/** Asserts the input normalises to `expected`. */
function accepts(platform: SocialPlatform, input: string, expected: string) {
  const result = parseSocialProfile(platform, input);
  assert.deepEqual(result, { ok: true, value: expected }, `${platform}: ${JSON.stringify(input)}`);
}

/** Asserts the input is refused with a message a baker can act on. */
function rejects(platform: SocialPlatform, input: string) {
  const result = parseSocialProfile(platform, input);
  assert.equal(result.ok, false, `${platform}: ${JSON.stringify(input)} should be rejected`);
  if (!result.ok) assert.ok(result.message.length > 10, "the message should explain what to do");
}

test("blank input clears the link rather than erroring", () => {
  for (const platform of ["instagram", "facebook", "tiktok", "youtube"] as const) {
    accepts(platform, "", "");
    accepts(platform, "   ", "");
  }
});

test("instagram accepts a handle, an @handle or a profile link", () => {
  accepts("instagram", "shaymaas.sourdough", "shaymaas.sourdough");
  accepts("instagram", "@shaymaas.sourdough", "shaymaas.sourdough");
  accepts("instagram", " @shaymaas.sourdough ", "shaymaas.sourdough");
  accepts("instagram", "https://www.instagram.com/shaymaas.sourdough/", "shaymaas.sourdough");
  accepts("instagram", "https://instagram.com/shaymaas.sourdough?igsh=abc123", "shaymaas.sourdough");
  accepts("instagram", "instagram.com/shaymaas.sourdough", "shaymaas.sourdough");
  accepts("instagram", "www.instagram.com/shaymaas_sourdough/", "shaymaas_sourdough");
});

test("instagram refuses posts, other sites and junk", () => {
  rejects("instagram", "https://www.instagram.com/p/C8abcDEF123/");
  rejects("instagram", "https://www.instagram.com/reel/C8abcDEF123/");
  rejects("instagram", "https://example.com/shaymaas.sourdough");
  rejects("instagram", "https://instagram.com.evil.example/shaymaas");
  rejects("instagram", "javascript:alert(1)");
  rejects("instagram", "shaymaas sourdough");
  rejects("instagram", "a".repeat(31));
});

test("facebook accepts usernames and the numeric page links Facebook hands out", () => {
  accepts("facebook", "shaymaas.sourdough", "shaymaas.sourdough");
  accepts("facebook", "@shaymaas.sourdough", "shaymaas.sourdough");
  accepts("facebook", "https://www.facebook.com/shaymaas.sourdough", "shaymaas.sourdough");
  accepts("facebook", "https://m.facebook.com/shaymaas.sourdough/?ref=bookmarks", "shaymaas.sourdough");
  accepts("facebook", "fb.com/shaymaas.sourdough", "shaymaas.sourdough");
  accepts(
    "facebook",
    "https://www.facebook.com/profile.php?id=61550000000000",
    "profile.php?id=61550000000000",
  );
  accepts(
    "facebook",
    "https://www.facebook.com/people/Shaymaas-Sourdough/61550000000000/",
    "people/Shaymaas-Sourdough/61550000000000",
  );
});

test("facebook refuses share links, groups and other sites", () => {
  rejects("facebook", "https://www.facebook.com/share/1AbCdEfGh/");
  rejects("facebook", "https://www.facebook.com/groups/123456789");
  rejects("facebook", "https://www.facebook.com/profile.php?id=abc");
  rejects("facebook", "https://facebook.evil.example/shaymaas");
  rejects("facebook", "shay");
});

test("tiktok accepts @handles and profile links", () => {
  accepts("tiktok", "@shaymaas.sourdough", "shaymaas.sourdough");
  accepts("tiktok", "shaymaas.sourdough", "shaymaas.sourdough");
  accepts("tiktok", "https://www.tiktok.com/@shaymaas.sourdough?lang=en", "shaymaas.sourdough");
  accepts("tiktok", "https://www.tiktok.com/@shaymaas.sourdough/video/7300000000000000000", "shaymaas.sourdough");
});

test("tiktok refuses short share links it cannot resolve", () => {
  rejects("tiktok", "https://vm.tiktok.com/ZMabc123/");
  rejects("tiktok", "https://www.tiktok.com/foryou");
});

test("youtube accepts @handles and channel links", () => {
  accepts("youtube", "@ShaymaasSourdough", "ShaymaasSourdough");
  accepts("youtube", "https://www.youtube.com/@ShaymaasSourdough/videos", "ShaymaasSourdough");
  accepts(
    "youtube",
    "https://www.youtube.com/channel/UC1234567890abcdefghijkl",
    "channel/UC1234567890abcdefghijkl",
  );
});

test("youtube refuses video links", () => {
  rejects("youtube", "https://youtu.be/dQw4w9WgXcQ");
  rejects("youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
});

test("profile urls are built on the platform's own https domain", () => {
  assert.equal(socialProfileUrl("instagram", "shaymaas.sourdough"), "https://www.instagram.com/shaymaas.sourdough/");
  assert.equal(socialProfileUrl("facebook", "shaymaas.sourdough"), "https://www.facebook.com/shaymaas.sourdough");
  assert.equal(
    socialProfileUrl("facebook", "profile.php?id=61550000000000"),
    "https://www.facebook.com/profile.php?id=61550000000000",
  );
  assert.equal(socialProfileUrl("tiktok", "shaymaas.sourdough"), "https://www.tiktok.com/@shaymaas.sourdough");
  assert.equal(socialProfileUrl("youtube", "ShaymaasSourdough"), "https://www.youtube.com/@ShaymaasSourdough");
  assert.equal(
    socialProfileUrl("youtube", "channel/UC1234567890abcdefghijkl"),
    "https://www.youtube.com/channel/UC1234567890abcdefghijkl",
  );
});

test("labels show the handle when there is one", () => {
  assert.equal(socialProfileLabel("instagram", "shaymaas.sourdough"), "@shaymaas.sourdough");
  assert.equal(socialProfileLabel("tiktok", "shaymaas.sourdough"), "@shaymaas.sourdough");
  assert.equal(socialProfileLabel("facebook", "shaymaas.sourdough"), "@shaymaas.sourdough");
  assert.equal(socialProfileLabel("facebook", "profile.php?id=61550000000000"), "Facebook page");
  assert.equal(socialProfileLabel("youtube", "channel/UC1234567890abcdefghijkl"), "YouTube channel");
});

const NONE = { instagramHandle: "", facebookHandle: "", tiktokHandle: "", youtubeHandle: "" };

test("socialLinks lists only the platforms that are filled in, in a fixed order", () => {
  const links = socialLinks({ ...NONE, tiktokHandle: "bakes", instagramHandle: "shaymaas.sourdough" });
  assert.deepEqual(
    links.map((l) => [l.platform, l.name, l.url, l.label]),
    [
      ["instagram", "Instagram", "https://www.instagram.com/shaymaas.sourdough/", "@shaymaas.sourdough"],
      ["tiktok", "TikTok", "https://www.tiktok.com/@bakes", "@bakes"],
    ],
  );
  assert.deepEqual(socialLinks(NONE), []);
});

test("socialLinks re-checks stored values, so older unvalidated data can't produce a bad link", () => {
  // The settings form used to store whatever was typed, minus a leading @.
  const links = socialLinks({
    ...NONE,
    instagramHandle: "https://www.instagram.com/shaymaas.sourdough/",
    facebookHandle: "javascript:alert(1)",
  });
  assert.deepEqual(
    links.map((l) => l.url),
    ["https://www.instagram.com/shaymaas.sourdough/"],
  );
});

test("a username needs at least one letter or number", () => {
  rejects("instagram", "...");
  rejects("instagram", "@__");
  rejects("facebook", ".....");
  rejects("tiktok", "@..");
  rejects("youtube", "@---");
  rejects("instagram", "https://www.instagram.com/..../");
  accepts("instagram", "@_shaymaa_", "_shaymaa_");
});
