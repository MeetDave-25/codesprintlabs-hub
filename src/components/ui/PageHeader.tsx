import { cn } from "@/lib/utils";

/**
 * Page title block. `title` may include an <em> which renders in the brand serif
 * with a lime highlight, e.g. <>Daily <em>report</em></>.
 */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-4 px-4 pt-5 pb-4 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:pt-8", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h1 className="text-[28px] leading-[1.05] font-bold tracking-[-0.035em] sm:text-4xl [&_em]:highlight [&_em]:font-normal">
          {title}
        </h1>
        {subtitle && <p className="mt-2 text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
