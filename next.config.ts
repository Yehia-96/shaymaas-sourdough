import type { NextConfig } from "next";

const config: NextConfig = {
  // Emits a self-contained server bundle with only the node_modules it
  // actually traced, which is what the Docker image runs. Without this the
  // image has to carry the whole dependency tree.
  output: "standalone",

  images: {
    // Photography is served from /public, and photos uploaded in the admin
    // from /media/<id> (stored in Postgres). Widths match the design: 200px
    // cards, 440px hero, 520px product main, 72px order-line thumbs.
    //
    // Set for a small server: Render's free plan has a tenth of a CPU, which
    // the site also needs for pages and database queries.
    //
    // WebP only: AVIF took over three times the CPU to make, about 17 seconds
    // of that tenth for the homepage's photos against 5.
    formats: ["image/webp"],
    // Converted photos are kept for a day. At Next's default of a minute, each
    // was made again on the first view after every minute, enough to starve
    // the rest of the site until Render's health check restarted it. Browsers
    // keep them a day too, so a photo in /public replaced under the same name
    // can look unchanged until then: give the new one a new name. (Uploaded
    // photos get a new address each time, so they're unaffected.)
    minimumCacheTTL: 86_400,
    // The only quality the site asks for (Next's default). Without this list,
    // anyone could request each photo at every quality from 1 to 100, each a
    // fresh conversion on that same tenth of a CPU.
    qualities: [75],
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1600],
    imageSizes: [72, 96, 128, 200, 256, 384, 440, 520],
  },
  // Catches links to routes that don't exist at build time — worth keeping on
  // while the remaining screens get filled in.
  typedRoutes: true,

  experimental: {
    // Next.js reads the whole request for any page or route the middleware
    // covers (the admin) before running it, keeping up to this much in
    // memory, whoever sent it. Nothing in the admin sends more than a few KB:
    // photos go to /api/product-photos, which the middleware doesn't cover.
    middlewareClientMaxBodySize: "1mb",
    // One thread for converting photos; lib/images.ts sets the same for
    // uploads. Extra threads can't add CPU the plan doesn't have; they only
    // crowd out the page renders and queries waiting alongside.
    imgOptConcurrency: 1,
  },
  // Server Actions keep Next's 1 MB request limit too, for the same reason:
  // it applies to every page on the site.
};

export default config;
