import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TEMPLATES,
  ORDER_BLANKS,
  fillTemplate,
  unknownBlanks,
  withDefaults,
  overridesOf,
  templateProblem,
} from "../../src/lib/message-templates";
import { orderWhatsappMessage, orderMessageValues } from "../../src/lib/whatsapp";
import { parseInstapayLink } from "../../src/lib/payment";

// --- filling in the blanks -------------------------------------------------

test("fills each blank with its value", () => {
  assert.equal(fillTemplate("Hi {name}, order {order_number}.", { name: "Nour", order_number: "#1225" }), "Hi Nour, order #1225.");
});

test("a line whose blanks are all empty is left out, so unset details don't leave a dangling label", () => {
  const template = "Pay here:\n• Wallet: {wallet}\n• InstaPay link: {instapay_link}\nThanks {name}";
  assert.equal(
    fillTemplate(template, { wallet: "010 1234 5678", instapay_link: "", name: "Nour" }),
    "Pay here:\n• Wallet: 010 1234 5678\nThanks Nour",
  );
});

test("a line keeps its text when at least one of its blanks has a value", () => {
  assert.equal(fillTemplate("Pay by {wallet} or {instapay}", { wallet: "", instapay: "me@instapay" }), "Pay by  or me@instapay");
});

test("text that isn't a known blank is left exactly as written", () => {
  assert.equal(fillTemplate("Hi {nmae} {", { name: "Nour" }), "Hi {nmae} {");
});

test("Windows line endings and outer blank lines are tidied", () => {
  assert.equal(fillTemplate("\r\nHi {name}\r\nBye\r\n\r\n", { name: "Nour" }), "Hi Nour\nBye");
});

test("finds blanks that don't exist, once each", () => {
  assert.deepEqual(unknownBlanks("Hi {nmae}, {name} {total} {nmae} {Total}", ORDER_BLANKS), ["nmae", "Total"]);
  assert.deepEqual(unknownBlanks("No blanks here", ORDER_BLANKS), []);
});

// --- which wording is used -------------------------------------------------

test("saved wording replaces the default; blank or missing wording falls back to it", () => {
  const templates = withDefaults({ "confirmed.en": "Thanks {name}!", "baked.en": "   ", nonsense: "x", "new.ar": 42 });
  assert.equal(templates["confirmed.en"], "Thanks {name}!");
  assert.equal(templates["baked.en"], DEFAULT_TEMPLATES["baked.en"]);
  assert.equal(templates["new.ar"], DEFAULT_TEMPLATES["new.ar"]);
  assert.equal("nonsense" in templates, false);
});

test("anything that isn't a saved set of messages gives the defaults", () => {
  assert.deepEqual(withDefaults(null), DEFAULT_TEMPLATES);
  assert.deepEqual(withDefaults("oops"), DEFAULT_TEMPLATES);
  assert.deepEqual(withDefaults([1, 2]), DEFAULT_TEMPLATES);
});

test("only wording that differs from the default is stored, tidied", () => {
  const stored = overridesOf({
    "confirmed.en": "  Thanks {name}!\r\nSee you soon  ",
    "baked.en": DEFAULT_TEMPLATES["baked.en"],
    "new.ar": "",
    greeting: `${DEFAULT_TEMPLATES.greeting}\n`,
  });
  assert.deepEqual(stored, { "confirmed.en": "Thanks {name}!\nSee you soon" });
  // Stored wording reads back as what was saved, the rest as the defaults.
  assert.equal(withDefaults(stored)["confirmed.en"], "Thanks {name}!\nSee you soon");
  assert.equal(withDefaults(stored).greeting, DEFAULT_TEMPLATES.greeting);
});

test("checks wording before it's saved", () => {
  assert.equal(templateProblem("new.en", "Hi {name}"), null);
  assert.match(templateProblem("new.en", "Hi {nmae}") ?? "", /\{nmae\}/);
  // The list of blanks is above the boxes, at the top of the page.
  assert.match(templateProblem("new.en", "Hi {nmae}") ?? "", /at the top of the page/);
  assert.match(templateProblem("new.en", "x".repeat(1001)) ?? "", /too long/i);
  // The greeting goes out before there's an order, so it has no blanks.
  assert.match(templateProblem("greeting", "Hi {name}") ?? "", /\{name\}/);
  assert.equal(templateProblem("greeting", "Hello!"), null);
});

// --- the order messages ----------------------------------------------------

type Status = "new" | "confirmed" | "baked" | "collected" | "cancelled";

const order = (status: Status, locale: "en" | "ar", slicing: "whole" | "sliced" = "whole") => ({
  orderNumber: 1225,
  customerName: "Nour Abdelrahman",
  wantedDate: new Date("2026-12-13T00:00:00.000Z"),
  totalEgp: 480,
  status,
  locale,
  slicing,
  items: [
    { quantity: 2, variant: { size: "large" as const, product: { nameEn: "Classic Sourdough", nameAr: "ساوردو سادة" } } },
    { quantity: 1, variant: { size: "mini" as const, product: { nameEn: "Double Chocolate", nameAr: "دبل شوكولاتة" } } },
  ],
});

const paid = { walletNumber: "010 1234 5678", instapayHandle: "shaymaa@instapay", instapayLink: "" };

// Written by the message code before the wording became editable: the
// defaults must say exactly the same.
const BEFORE: Record<string, string> = {
  "new.en":
    "Hi Nour, this is Shaymaa's Sourdough 🌾\nThank you for your order #1225 — 2× Classic Sourdough (large), 1× Double Chocolate (mini) for Sun 13 Dec, 480 EGP in total.\n\nTo confirm it, please send 480 EGP to:\n• Wallet: 010 1234 5678\n• InstaPay: shaymaa@instapay\n\nSend me a screenshot once it's done and I'll confirm your bake 🍞",
  "new.ar":
    "مرحباً Nour، معك شيماء ساوردو 🌾\nشكراً لطلبك #1225 — 2× ساوردو سادة، 1× ميني دبل شوكولاتة ليوم الأحد، ١٣ ديسمبر، بإجمالي 480 جنيه.\n\nلتأكيد الطلب، من فضلك حوّل 480 جنيه على:\n• محفظة: 010 1234 5678\n• إنستاباي: shaymaa@instapay\n\nوابعتلي صورة التحويل وأأكد لك الطلب 🍞",
  "confirmed.en":
    "Hi Nour, your transfer came through and your order #1225 is confirmed for Sun 13 Dec — 2× Classic Sourdough (large), 1× Double Chocolate (mini), 480 EGP. Thank you 🌾",
  "confirmed.ar":
    "مرحباً Nour، وصلني التحويل وتم تأكيد طلبك #1225 ليوم الأحد، ١٣ ديسمبر — 2× ساوردو سادة، 1× ميني دبل شوكولاتة، 480 جنيه. شكراً لك 🌾",
  "baked.en.sliced": "Hi Nour, your order #1225 is ready — 2× Classic Sourdough (large), 1× Double Chocolate (mini), sliced, 480 EGP.",
  "baked.ar.sliced": "مرحباً Nour، طلبك #1225 جاهز — 2× ساوردو سادة، 1× ميني دبل شوكولاتة (مقطّع)، 480 جنيه.",
  "collected.en": "Hi Nour, about your order #1225.",
  "cancelled.ar": "مرحباً Nour، بخصوص طلبك #1225.",
};

test("the default messages read exactly as they did before they became editable", () => {
  assert.equal(orderWhatsappMessage(order("new", "en"), paid), BEFORE["new.en"]);
  assert.equal(orderWhatsappMessage(order("new", "ar"), paid), BEFORE["new.ar"]);
  assert.equal(orderWhatsappMessage(order("confirmed", "en"), paid), BEFORE["confirmed.en"]);
  assert.equal(orderWhatsappMessage(order("confirmed", "ar"), paid), BEFORE["confirmed.ar"]);
  assert.equal(orderWhatsappMessage(order("baked", "en", "sliced"), paid), BEFORE["baked.en.sliced"]);
  assert.equal(orderWhatsappMessage(order("baked", "ar", "sliced"), paid), BEFORE["baked.ar.sliced"]);
  assert.equal(orderWhatsappMessage(order("collected", "en"), paid), BEFORE["collected.en"]);
  assert.equal(orderWhatsappMessage(order("cancelled", "ar"), paid), BEFORE["cancelled.ar"]);
});

test("the InstaPay link goes into the payment details, in both languages", () => {
  const withLink = { ...paid, instapayLink: "https://ipn.eg/S/shaymaa/instapay/AbC123" };
  assert.match(
    orderWhatsappMessage(order("new", "en"), withLink),
    /• InstaPay: shaymaa@instapay\n• InstaPay link: https:\/\/ipn\.eg\/S\/shaymaa\/instapay\/AbC123\n\nSend me/,
  );
  assert.match(orderWhatsappMessage(order("new", "ar"), withLink), /• رابط إنستاباي: https:\/\/ipn\.eg\/S\/shaymaa\/instapay\/AbC123/);
});

test("with no payment details set, the message still says how to pay", () => {
  const none = { walletNumber: " ", instapayHandle: "", instapayLink: "" };
  assert.match(orderWhatsappMessage(order("new", "en"), none), /send 480 EGP to:\n• Wallet or InstaPay\n\nSend me/);
  assert.match(orderWhatsappMessage(order("new", "ar"), none), /جنيه على:\n• المحفظة أو إنستاباي\n\n/);
});

test("the baker's own wording is used, in the language the customer ordered in", () => {
  const templates = withDefaults({
    "confirmed.en": "Thanks {name}! {order_number} is booked for {date}.\nPay link: {instapay_link}",
    "confirmed.ar": "شكراً {name}",
  });
  assert.equal(orderWhatsappMessage(order("confirmed", "en"), paid, templates), "Thanks Nour! #1225 is booked for Sun 13 Dec.");
  assert.equal(orderWhatsappMessage(order("confirmed", "ar"), paid, templates), "شكراً Nour");
});

test("every blank a message can use has a value", () => {
  const values = orderMessageValues(order("new", "en"), { ...paid, instapayLink: "https://ipn.eg/S/x" });
  assert.deepEqual(Object.keys(values).sort(), [...ORDER_BLANKS].sort());
  assert.equal(values.instapay_link, "https://ipn.eg/S/x");
  assert.equal(values.total, "480");
});

// --- the InstaPay link setting -------------------------------------------

test("an InstaPay link is kept as a full https link", () => {
  assert.deepEqual(parseInstapayLink(""), { ok: true, value: "" });
  assert.deepEqual(parseInstapayLink("  https://ipn.eg/S/shaymaa/instapay/AbC123 "), {
    ok: true,
    value: "https://ipn.eg/S/shaymaa/instapay/AbC123",
  });
  // Pasted without the https:// part.
  assert.deepEqual(parseInstapayLink("ipn.eg/S/shaymaa/instapay/AbC123"), {
    ok: true,
    value: "https://ipn.eg/S/shaymaa/instapay/AbC123",
  });
});

test("anything that isn't a plain https link is refused", () => {
  for (const bad of ["http://ipn.eg/S/x", "javascript:alert(1)", "not a link", "https://ipn .eg/S/x", "https://localhost/x", `https://ipn.eg/${"x".repeat(300)}`]) {
    assert.equal(parseInstapayLink(bad).ok, false, bad);
  }
});
