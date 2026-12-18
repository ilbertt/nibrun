import { trackEvent } from '@repo/analytics';
import { useEffect, useRef } from 'react';

const PRICING_VIEW_THRESHOLD = 0.5;

export function usePricingView() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const viewed = useRef(false);

  useEffect(() => {
    const heading = headingRef.current;
    if (!heading || viewed.current) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          !viewed.current &&
          entries.some(
            (entry) => entry.isIntersecting && entry.intersectionRatio >= PRICING_VIEW_THRESHOLD,
          )
        ) {
          viewed.current = true;
          trackEvent({ name: 'pricing_viewed', data: {} });
          observer.disconnect();
        }
      },
      { threshold: PRICING_VIEW_THRESHOLD },
    );
    observer.observe(heading);
    return () => observer.disconnect();
  }, []);

  return headingRef;
}
