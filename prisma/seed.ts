/**
 * Seed data.
 *
 * Prices and both name languages are transcribed from the client's printed
 * price list (design/Price_list.jpeg) and verified against it.
 *
 * This is the *starting* catalogue only. After the first run the database is
 * the source of truth — the baker edits prices, copy and photos at
 * /admin/products — and re-running the seed leaves existing loaves alone.
 *
 * Arabic numeral convention, copied from the design: prices use Western
 * digits (180), Arabic prose uses Arabic-Indic digits (٢٤–٤٨ ساعة).
 *
 * COPY STATUS: only `double-chocolate` has real client copy (lifted from the
 * prototype's product page). The other five descriptions are written to match
 * its voice and are marked PLACEHOLDER — get them signed off before launch.
 */
import { PrismaClient, LoafSize } from "@prisma/client";
// Relative rather than the "@/" alias: this runs under tsx, outside Next's
// module resolution.
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

type Seed = {
  slug: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  ingredientsEn: string;
  ingredientsAr: string;
  large: number;
  mini: number;
  /** [filename, alt] — first entry is primary. */
  images: [string, string][];
  copyApproved: boolean;
};

const PRODUCTS: Seed[] = [
  {
    slug: "classic",
    nameEn: "Classic Sourdough",
    nameAr: "ساوردو سادة",
    descriptionEn:
      "Just flour, water and salt, fermented 24–48 hours. An open crumb, a deep golden crust and the gentle sourness only slow time gives. Our everyday loaf.",
    descriptionAr:
      "دقيق وماء وملح فقط، مخمّر من ٢٤ إلى ٤٨ ساعة. قلب مفتوح وقشرة ذهبية وحموضة خفيفة لا يمنحها إلا الوقت. رغيفنا اليومي.",
    ingredientsEn: "Wheat flour, water, salt, sourdough starter.",
    ingredientsAr: "دقيق قمح، ماء، ملح، خميرة العجين المخمّر.",
    large: 180,
    mini: 120,
    images: [
      ["classic.jpg", "A classic sourdough loaf with a deep golden crust"],
      ["crumb.jpg", "The open crumb of a classic sourdough loaf, sliced"],
      ["hero-classic.jpg", "A whole classic sourdough loaf on a linen cloth"],
      ["gallery-1.jpg", "A classic sourdough loaf, freshly baked"],
    ],
    copyApproved: false,
  },
  {
    slug: "whole-wheat",
    nameEn: "Whole Wheat Sourdough",
    nameAr: "ساوردو قمح كامل",
    descriptionEn:
      "Stone-ground whole wheat on a long, slow ferment. Nuttier and denser than the classic, with a darker crust. Good with cheese, better with olive oil.",
    descriptionAr:
      "قمح كامل مطحون على الحجر مع تخمير بطيء وطويل. نكهة أعمق وقوام أكثف من السادة، وقشرة أغمق. جميل مع الجبن، وأجمل مع زيت الزيتون.",
    ingredientsEn: "Whole wheat flour, wheat flour, water, salt, sourdough starter.",
    ingredientsAr: "دقيق قمح كامل، دقيق قمح، ماء، ملح، خميرة العجين المخمّر.",
    large: 200,
    mini: 140,
    images: [["whole-wheat.jpg", "A seeded whole wheat sourdough loaf"]],
    copyApproved: false,
  },
  {
    slug: "cheese",
    nameEn: "Cheese Sourdough",
    nameAr: "ساوردو جبن",
    descriptionEn:
      "Folded through with cheese that melts into pockets as it bakes and crisps where it meets the crust. Rich enough to eat on its own, straight from the oven.",
    descriptionAr:
      "معجون بالجبن الذي يذوب في جيوب صغيرة أثناء الخبز ويتحمّص عند القشرة. غني بما يكفي لتأكله وحده، ساخناً من الفرن.",
    ingredientsEn: "Wheat flour, water, cheese, salt, sourdough starter.",
    ingredientsAr: "دقيق قمح، ماء، جبن، ملح، خميرة العجين المخمّر.",
    large: 260,
    mini: 160,
    // PLACEHOLDER PHOTO — no real cheese loaf shot was supplied.
    images: [["cheese.jpg", "Two floured sourdough loaves"]],
    copyApproved: false,
  },
  {
    slug: "olive",
    nameEn: "Olive Sourdough",
    nameAr: "ساوردو زيتون",
    descriptionEn:
      "Whole olives folded in at the last turn so they stay in generous pieces. Salty, savoury and deeply fragrant. Made for a table with olive oil and za'atar on it.",
    descriptionAr:
      "زيتون كامل يُضاف في آخر طية ليبقى بقطع كبيرة. مالح وشهي وعطري. صُنع لمائدة عليها زيت زيتون وزعتر.",
    ingredientsEn: "Wheat flour, water, olives, salt, sourdough starter.",
    ingredientsAr: "دقيق قمح، ماء، زيتون، ملح، خميرة العجين المخمّر.",
    large: 260,
    mini: 160,
    images: [["olive.jpg", "An olive sourdough loaf"]],
    copyApproved: false,
  },
  {
    slug: "tomato-cheese",
    nameEn: "Sun-dried Tomato & Cheese Sourdough",
    nameAr: "ساوردو طماطم مجففة وجبن",
    descriptionEn:
      "Sun-dried tomatoes and cheese folded together — sweet, salty and slightly chewy against the open crumb. The one that disappears fastest at a gathering.",
    descriptionAr:
      "طماطم مجففة وجبن معاً — حلاوة وملوحة وقوام مطاطي خفيف مع القلب المفتوح. الأسرع اختفاءً على أي مائدة.",
    ingredientsEn: "Wheat flour, water, sun-dried tomatoes, cheese, salt, sourdough starter.",
    ingredientsAr: "دقيق قمح، ماء، طماطم مجففة، جبن، ملح، خميرة العجين المخمّر.",
    large: 300,
    mini: 180,
    // PLACEHOLDER PHOTO — no real sun-dried tomato & cheese shot was supplied.
    images: [["tomato-cheese.jpg", "A seeded sourdough loaf"]],
    copyApproved: false,
  },
  {
    slug: "double-chocolate",
    nameEn: "Double Chocolate Sourdough",
    nameAr: "ساوردو شوكولاتة دوبل",
    // Real client copy, verbatim from the prototype product page.
    descriptionEn:
      "Dark cocoa dough folded with chocolate chunks, fermented 24–48 hours so the sweetness stays deep rather than sugary. Scored and baked dark. Best warm, or toasted the next morning.",
    descriptionAr:
      "عجين كاكاو داكن مع قطع شوكولاتة، مخمّر من ٢٤ إلى ٤٨ ساعة لتبقى الحلاوة عميقة لا سكرية. يُشرَط ويُخبز داكناً. الأفضل دافئاً، أو محمّصاً في صباح اليوم التالي.",
    ingredientsEn: "Wheat flour, water, cocoa, dark chocolate, sugar, salt, sourdough starter.",
    ingredientsAr: "دقيق قمح، ماء، كاكاو، شوكولاتة داكنة، سكر، ملح، خميرة العجين المخمّر.",
    large: 300,
    mini: 180,
    images: [
      ["double-chocolate.jpg", "A double chocolate sourdough loaf, scored and baked dark"],
      ["crumb.jpg", "The crumb of a sourdough loaf, sliced"],
      ["gallery-1.jpg", "A freshly baked sourdough loaf"],
    ],
    copyApproved: true,
  },
];

async function main() {
  // Say out loud which database this is about to write to.
  //
  // Learned the hard way: seeding production while a development .env was
  // loaded silently created an admin account there, using SEED_ADMIN_* values
  // meant for local use. The seed had no idea it had changed target, and
  // neither did anyone watching the output.
  const host = (process.env.DATABASE_URL ?? "").match(/@([^/]+)\//)?.[1] ?? "unknown host";
  console.log(`Seeding ${host}`);

  // Once a loaf exists, the baker owns it: prices, copy, photos and whether
  // it's on sale are edited at /admin/products. This script is re-run to
  // create the admin login (see DEPLOY.md), so it must never put the printed
  // price list back over her changes — existing loaves are left untouched and
  // only missing ones are added.
  let added = 0;
  for (const [i, p] of PRODUCTS.entries()) {
    const existing = await prisma.product.findUnique({ where: { slug: p.slug }, select: { id: true } });
    if (existing) continue;

    await prisma.product.create({
      data: {
        slug: p.slug,
        nameEn: p.nameEn,
        nameAr: p.nameAr,
        descriptionEn: p.descriptionEn,
        descriptionAr: p.descriptionAr,
        ingredientsEn: p.ingredientsEn,
        ingredientsAr: p.ingredientsAr,
        sortOrder: i,
        variants: {
          create: [
            { size: LoafSize.large, priceEgp: p.large },
            { size: LoafSize.mini, priceEgp: p.mini },
          ],
        },
        images: {
          create: p.images.map(([file, alt], idx) => ({
            url: `/images/${file}`,
            alt,
            isPrimary: idx === 0,
            sortOrder: idx,
          })),
        },
      },
    });
    added++;
  }
  console.log(
    `  catalogue: ${added} loaves added, ${PRODUCTS.length - added} already present (left as edited)`,
  );

  // The design shows references in the #1040s, so orders start at 1001 rather
  // than reading as #1. Custom requests share the admin queue and the same
  // #nnnn style, so they start at 5001 — a reference then says which kind of
  // thing it is on sight. Only safe to set while each table is empty.
  if ((await prisma.order.count()) === 0) {
    await prisma.$executeRawUnsafe(`ALTER SEQUENCE "Order_orderNumber_seq" RESTART WITH 1001`);
    console.log("  order sequence: restarted at 1001");
  }
  if ((await prisma.customRequest.count()) === 0) {
    await prisma.$executeRawUnsafe(
      `ALTER SEQUENCE "CustomRequest_requestNumber_seq" RESTART WITH 5001`,
    );
    console.log("  custom request sequence: restarted at 5001");
  }

  // Everything the prototype renders as an orange [TBC] marker. Left blank on
  // purpose — the UI shows a [TBC] chip for any empty value, which keeps the
  // open questions visible instead of inventing answers.
  await prisma.siteSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton", leadTimeHours: 48, accentColor: "#b4643c" },
  });

  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;

  // Creating a login is the one genuinely dangerous thing this script does,
  // and SEED_ADMIN_* is easy to inherit from a .env that was loaded for some
  // other purpose. Requiring a separate confirmation means an account can only
  // appear on a database someone deliberately aimed at.
  const confirmed = process.env.SEED_ADMIN_EXPLICIT === "yes";

  if (email && password && !confirmed) {
    console.log(
      `  admin user: SKIPPED — SEED_ADMIN_* is set, but confirm you mean ${host}\n` +
        `              by re-running with SEED_ADMIN_EXPLICIT=yes`,
    );
  } else if (email && password) {
    await prisma.adminUser.upsert({
      where: { email },
      update: {},
      create: {
        email,
        passwordHash: hashPassword(password),
        displayName: "Shaymaa",
        role: "owner",
      },
    });
    console.log(`  admin user: ${email}`);
  } else {
    console.log("  admin user: skipped (set SEED_ADMIN_EMAIL + SEED_ADMIN_PASSWORD)");
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
