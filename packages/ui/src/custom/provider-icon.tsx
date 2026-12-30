import type { Provider } from '@repo/ui/lib/providers';

export function ProviderIcon({ provider, className }: { provider: Provider; className: string }) {
  return (
    <picture className={`scheme-light-dark shrink-0 ${className}`}>
      {provider.darkIcon && (
        <source media="(prefers-color-scheme: dark)" srcSet={provider.darkIcon} />
      )}
      <img className="size-full object-contain" src={provider.icon} alt="" width={24} height={24} />
    </picture>
  );
}
