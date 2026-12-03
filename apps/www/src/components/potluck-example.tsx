import { Button } from '@repo/ui/components/button';
import { Card } from '@repo/ui/components/card';
import { useState } from 'react';

export function PotluckExample() {
  const [bringingDessert, setBringingDessert] = useState(false);

  return (
    <Card surface="molded" className="mx-auto w-full max-w-[26rem] gap-0 px-6 py-7 sm:px-9 sm:py-9">
      <img
        src="/sunday-potluck.webp"
        alt=""
        width={660}
        height={330}
        className="mx-auto mb-4 w-[77%]"
      />
      <h2 className="mb-5 text-center font-bold text-[clamp(1.9rem,3.8vw,3rem)] leading-none tracking-[-0.065em]">
        Sunday potluck
      </h2>
      <dl className="divide-y border-y text-base sm:text-lg">
        <div className="flex justify-between py-2">
          <dt className="font-semibold">Bread</dt>
          <dd>Ana</dd>
        </div>
        <div className="flex justify-between py-2">
          <dt className="font-semibold">Drinks</dt>
          <dd>Luca</dd>
        </div>
      </dl>
      <Button
        variant="tactile"
        aria-label="I’ll bring dessert"
        aria-pressed={bringingDessert}
        onClick={() => setBringingDessert(!bringingDessert)}
        className="mt-5 h-12 w-full rounded-2xl font-bold text-lg"
      >
        {bringingDessert ? 'Dessert · You ✓' : 'I’ll bring dessert'}
      </Button>
    </Card>
  );
}
