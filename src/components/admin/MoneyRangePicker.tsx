import Form from "next/form";
import Link from "next/link";
import { RANGE_PRESETS, type MoneyRange } from "@/lib/money";

/**
 * The money page's date range: a preset, or any two dates. It's all in the
 * page's address, so a range can be bookmarked and the back button works.
 */
export function MoneyRangePicker({ range }: { range: MoneyRange }) {
  const pill = "inline-flex items-center rounded-full px-5 py-[10px] text-[15px] no-underline transition-colors hover:no-underline max-md:min-h-11";

  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <ul className="flex flex-wrap gap-2" aria-label="Date range">
        {RANGE_PRESETS.map((preset) => {
          const selected = preset.key === range.key;
          return (
            <li key={preset.key}>
              <Link
                href={`/admin/money?range=${preset.key}`}
                aria-current={selected ? "true" : undefined}
                className={`${pill} ${
                  selected ? "bg-dark text-page" : "border border-line-strong text-body hover:border-accent hover:text-accent"
                }`}
              >
                {preset.label}
              </Link>
            </li>
          );
        })}
      </ul>

      <Form action="/admin/money" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="range" value="custom" />
        <DateField name="from" label="From" value={range.from} />
        <DateField name="to" label="To" value={range.to} />
        <button
          type="submit"
          className={`${pill} ${range.key === "custom" ? "bg-dark text-page" : "border border-line-strong text-body hover:border-accent hover:text-accent"}`}
        >
          Show these dates
        </button>
      </Form>
    </div>
  );
}

function DateField({ name, label, value }: { name: string; label: string; value: string }) {
  return (
    <label className="block text-sm text-body">
      {label}
      <input
        type="date"
        name={name}
        defaultValue={value}
        // A new range resets the box to that range's dates.
        key={value}
        className="mt-[6px] block rounded-input border border-line-strong bg-page px-[13px] py-[9px] font-sans text-[15px] text-ink focus:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
      />
    </label>
  );
}
