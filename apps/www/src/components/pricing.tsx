import { ADD_ON_MONTHLY_USD, PRICING_PLANS } from '@repo/global-constants';
import { usePricingView } from '#lib/hooks/use-pricing.ts';

const ADD_ONS = [
  { name: 'Always-on', detail: 'Keep one more app awake.' },
  { name: 'Memory', detail: '256 MB more RAM per app.' },
  { name: 'Storage', detail: '8 GB more storage per app.' },
];

function PriceRow({
  name,
  detail,
  monthlyUsd,
}: {
  name: string;
  detail: string;
  monthlyUsd: number;
}) {
  return (
    <tr>
      <th scope="row" className="text-left font-medium">
        {name}
        <span className="mt-1 block text-pretty font-normal text-muted-foreground text-sm">
          {detail}
        </span>
      </th>
      <td className="whitespace-nowrap pl-3 text-right text-muted-foreground text-sm">
        <span className="mr-1 font-semibold text-2xl text-foreground tracking-tight sm:text-3xl">
          ${monthlyUsd}
        </span>
        /mo
      </td>
    </tr>
  );
}

export function Pricing() {
  const headingRef = usePricingView();

  return (
    <section
      id="pricing"
      className="grid w-full gap-10 border-border/60 border-t py-16 sm:py-20 md:grid-cols-2 md:gap-0"
    >
      <div className="md:pr-10 lg:pr-16">
        <h2
          ref={headingRef}
          id="plans"
          className="font-semibold text-2xl tracking-tight sm:text-3xl"
        >
          Pricing
        </h2>
        <table aria-labelledby="plans" className="w-full [&_tr>*]:pt-6">
          <tbody>
            {PRICING_PLANS.map(({ name, monthlyUsd, detail }) => (
              <PriceRow key={name} name={name} detail={detail} monthlyUsd={monthlyUsd} />
            ))}
          </tbody>
        </table>
        <p className="mt-6 text-pretty text-muted-foreground text-sm">
          Paid plans include unlimited apps and custom domains.
        </p>
      </div>
      <div className="md:border-border/60 md:border-l md:pl-10 lg:pl-16">
        <h2 id="add-ons" className="font-semibold text-2xl tracking-tight sm:text-3xl">
          Add-ons
        </h2>
        <table aria-labelledby="add-ons" className="w-full [&_tr>*]:pt-6">
          <tbody>
            {ADD_ONS.map(({ name, detail }) => (
              <PriceRow key={name} name={name} detail={detail} monthlyUsd={ADD_ON_MONTHLY_USD} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
