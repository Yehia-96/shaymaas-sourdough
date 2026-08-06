/**
 * Feature switches.
 *
 * These hide things that are built and working but that the client doesn't
 * want customers to see yet. Nothing is deleted: the database columns, the
 * validation and the admin display all stay, so flipping a flag back to `true`
 * restores the feature with no migration and no lost history.
 */

/**
 * The whole / sliced choice.
 *
 * Off for now at the client's request. While it's off:
 *  - the pickers on the product page and checkout are hidden;
 *  - every order is stored as `whole`, which is the schema default;
 *  - all copy offering slicing is withdrawn — the homepage note, the hero and
 *    price-list straplines, the product eyebrow, the FAQ entry, and the
 *    "sliced and ready to serve" line on custom orders;
 *  - the admin order view and the WhatsApp message stop mentioning it.
 *
 * Two mentions of slicing deliberately stay, because neither offers it as a
 * service: the "cut-side down… or slice and freeze" keeping advice, which is
 * something the customer does at home, and the alt text on a photo of a sliced
 * loaf, which describes the picture.
 *
 * Setting this back to `true` restores every one of those in place.
 */
export const SLICING_ENABLED = false;
