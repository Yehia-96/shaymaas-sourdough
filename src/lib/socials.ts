/**
 * The bakery's social media profiles, linked from the footer and the contact
 * page and edited at /admin/settings.
 *
 * Each is stored as the part of the profile link that identifies the account —
 * usually the bare username, without an @ — and turned back into a link here.
 * Parsing accepts what someone is likely to paste: "@name", "name", or the
 * profile link copied from the app or the address bar.
 *
 * Links are only ever built on the platform's own https domain, from values
 * that match the patterns below, so nothing typed into settings can become a
 * `javascript:` or off-site link. `socialLinks` re-parses what it reads for the
 * same reason: before this module the form stored whatever was typed, minus a
 * leading @, so older rows may hold a pasted URL.
 */

export const SOCIAL_PLATFORMS = ["instagram", "facebook", "tiktok", "youtube"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export const SOCIAL_NAME: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
};

export type SocialParseResult = { ok: true; value: string } | { ok: false; message: string };

type Rule = {
  /** Hosts profile links live on, after dropping www./m./mobile./web. */
  hosts: string[];
  /** Hosts that belong to the platform but never point at a profile. */
  refusedHosts?: Record<string, string>;
  /** Full-match patterns for every form this platform is stored in. */
  stored: RegExp[];
  /** A handle typed on its own, with any @ already removed. */
  username: RegExp;
  /** Path segments (and query) of a profile link -> stored value. */
  fromPath: (segments: string[], url: URL) => SocialParseResult;
  url: (value: string) => string;
  label: (value: string) => string;
};

const ok = (value: string): SocialParseResult => ({ ok: true, value });
const fail = (message: string): SocialParseResult => ({ ok: false, message });

function notAProfile(platform: SocialPlatform): SocialParseResult {
  const name = SOCIAL_NAME[platform];
  return fail(
    `That link goes to a post or a share, not your ${name} profile. Open your profile, copy its link, or just type your @username.`,
  );
}

function badUsername(platform: SocialPlatform): SocialParseResult {
  const name = SOCIAL_NAME[platform];
  return fail(`That doesn't look like a ${name} username. Type it like @shaymaas.sourdough, or paste your profile link.`);
}

/** At least one letter or digit: "..." or "@__" is not a profile. */
const HAS_ALNUM = "(?=.*[A-Za-z0-9])";

const IG_USER = new RegExp(`^${HAS_ALNUM}[A-Za-z0-9._]{1,30}$`);
const IG_NOT_PROFILES = new Set(["p", "reel", "reels", "tv", "stories", "explore", "accounts", "direct", "about"]);

const TIKTOK_USER = new RegExp(`^${HAS_ALNUM}[A-Za-z0-9._]{2,24}$`);

const YT_HANDLE = new RegExp(`^${HAS_ALNUM}[A-Za-z0-9._-]{3,30}$`);
const YT_CHANNEL = /^channel\/UC[A-Za-z0-9_-]{22}$/;
const YT_NOT_PROFILES = new Set(["watch", "shorts", "live", "playlist", "embed", "results", "feed"]);

const FB_USER = new RegExp(`^${HAS_ALNUM}[A-Za-z0-9.]{5,50}$`);
const FB_PROFILE_ID = /^profile\.php\?id=\d{5,20}$/;
const FB_NAMED_PAGE = /^(people|pages)\/[A-Za-z0-9%._-]{1,150}\/\d{5,20}$/;
const FB_NOT_PROFILES = new Set([
  "share",
  "sharer",
  "sharer.php",
  "groups",
  "events",
  "watch",
  "photo",
  "photo.php",
  "photos",
  "posts",
  "story.php",
  "permalink.php",
  "reel",
  "reels",
  "videos",
  "video.php",
  "marketplace",
  "hashtag",
  "login",
  "home.php",
  "help",
  "l.php",
  "dialog",
]);

const RULES: Record<SocialPlatform, Rule> = {
  instagram: {
    hosts: ["instagram.com", "instagr.am"],
    stored: [IG_USER],
    username: IG_USER,
    fromPath: ([first]) => {
      if (!first) return badUsername("instagram");
      if (IG_NOT_PROFILES.has(first.toLowerCase())) return notAProfile("instagram");
      return IG_USER.test(first) ? ok(first) : badUsername("instagram");
    },
    url: (v) => `https://www.instagram.com/${v}/`,
    label: (v) => `@${v}`,
  },

  facebook: {
    hosts: ["facebook.com", "fb.com", "fb.me"],
    stored: [FB_USER, FB_PROFILE_ID, FB_NAMED_PAGE],
    username: FB_USER,
    fromPath: (segments, url) => {
      const [first, second, third] = segments;
      if (!first) return badUsername("facebook");

      if (first === "profile.php") {
        const id = url.searchParams.get("id") ?? "";
        return /^\d{5,20}$/.test(id) ? ok(`profile.php?id=${id}`) : notAProfile("facebook");
      }
      // New-style Pages without a username: /people/<Name>/<id>/
      if (first === "people" || first === "pages") {
        const value = `${first}/${second ?? ""}/${third ?? ""}`;
        return FB_NAMED_PAGE.test(value) ? ok(value) : notAProfile("facebook");
      }
      if (FB_NOT_PROFILES.has(first.toLowerCase())) return notAProfile("facebook");
      return FB_USER.test(first) ? ok(first) : badUsername("facebook");
    },
    url: (v) => `https://www.facebook.com/${v}`,
    label: (v) => (FB_USER.test(v) ? `@${v}` : "Facebook page"),
  },

  tiktok: {
    hosts: ["tiktok.com"],
    refusedHosts: {
      "vm.tiktok.com":
        "Short share links can't be used here. Open your TikTok profile and copy its link, or just type your @username.",
      "vt.tiktok.com":
        "Short share links can't be used here. Open your TikTok profile and copy its link, or just type your @username.",
    },
    stored: [TIKTOK_USER],
    username: TIKTOK_USER,
    fromPath: ([first]) => {
      if (!first?.startsWith("@")) return notAProfile("tiktok");
      const user = first.slice(1);
      return TIKTOK_USER.test(user) ? ok(user) : badUsername("tiktok");
    },
    url: (v) => `https://www.tiktok.com/@${v}`,
    label: (v) => `@${v}`,
  },

  youtube: {
    hosts: ["youtube.com"],
    refusedHosts: {
      "youtu.be":
        "That's a link to a video. Open your YouTube channel and copy its link, or just type your @handle.",
    },
    stored: [YT_HANDLE, YT_CHANNEL],
    username: YT_HANDLE,
    fromPath: ([first, second]) => {
      if (!first) return badUsername("youtube");
      if (first.startsWith("@")) {
        const handle = first.slice(1);
        return YT_HANDLE.test(handle) ? ok(handle) : badUsername("youtube");
      }
      if (first === "channel" && second && YT_CHANNEL.test(`channel/${second}`)) {
        return ok(`channel/${second}`);
      }
      if (YT_NOT_PROFILES.has(first.toLowerCase())) {
        return fail(
          "That's a link to a video. Open your YouTube channel and copy its link, or just type your @handle.",
        );
      }
      return badUsername("youtube");
    },
    url: (v) => (YT_CHANNEL.test(v) ? `https://www.youtube.com/${v}` : `https://www.youtube.com/@${v}`),
    label: (v) => (YT_CHANNEL.test(v) ? "YouTube channel" : `@${v}`),
  },
};

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

function bareHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^(www|m|mobile|web)\./, "");
}

function fromLink(platform: SocialPlatform, raw: string): SocialParseResult {
  const rule = RULES[platform];
  const name = SOCIAL_NAME[platform];

  let url: URL;
  try {
    url = new URL(HAS_SCHEME.test(raw) ? raw : `https://${raw}`);
  } catch {
    return fail(`That link doesn't look right. Paste your ${name} profile link, or just type your @username.`);
  }

  const host = bareHost(url.hostname);
  const refused = rule.refusedHosts?.[url.hostname.toLowerCase()] ?? rule.refusedHosts?.[host];
  if (refused) return fail(refused);

  if ((url.protocol !== "https:" && url.protocol !== "http:") || !rule.hosts.includes(host)) {
    return fail(`That isn't a ${name} link. Paste your ${name} profile link, or just type your @username.`);
  }

  return rule.fromPath(url.pathname.split("/").filter(Boolean), url);
}

/**
 * Normalises what was typed into the stored form. Blank clears the link.
 * Idempotent: a stored value parses to itself.
 */
export function parseSocialProfile(platform: SocialPlatform, input: string): SocialParseResult {
  const raw = input.trim();
  if (!raw) return ok("");

  const rule = RULES[platform];
  if (rule.stored.some((pattern) => pattern.test(raw))) {
    // "instagram.com" on its own matches the username pattern but isn't one.
    if (rule.hosts.includes(bareHost(raw))) return badUsername(platform);
    return ok(raw);
  }

  if (HAS_SCHEME.test(raw) || raw.includes("/")) return fromLink(platform, raw);

  const handle = raw.replace(/^@/, "");
  return rule.username.test(handle) ? ok(handle) : badUsername(platform);
}

/** Profile link for a stored value. Only call with values from `parseSocialProfile`. */
export function socialProfileUrl(platform: SocialPlatform, value: string): string {
  return RULES[platform].url(value);
}

/** How the profile is shown on the page, e.g. "@shaymaas.sourdough". */
export function socialProfileLabel(platform: SocialPlatform, value: string): string {
  return RULES[platform].label(value);
}

export type SocialHandles = {
  instagramHandle: string;
  facebookHandle: string;
  tiktokHandle: string;
  youtubeHandle: string;
};

export type SocialLink = {
  platform: SocialPlatform;
  name: string;
  url: string;
  label: string;
};

const FIELD: Record<SocialPlatform, keyof SocialHandles> = {
  instagram: "instagramHandle",
  facebook: "facebookHandle",
  tiktok: "tiktokHandle",
  youtube: "youtubeHandle",
};

/** The profiles that are filled in and valid, in a fixed display order. */
export function socialLinks(handles: SocialHandles): SocialLink[] {
  return SOCIAL_PLATFORMS.flatMap((platform) => {
    const parsed = parseSocialProfile(platform, handles[FIELD[platform]] ?? "");
    if (!parsed.ok || !parsed.value) return [];
    return [
      {
        platform,
        name: SOCIAL_NAME[platform],
        url: socialProfileUrl(platform, parsed.value),
        label: socialProfileLabel(platform, parsed.value),
      },
    ];
  });
}
