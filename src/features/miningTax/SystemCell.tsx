import { HintText } from '@/components/ui/HintText';
import { SecurityValue } from '@/features/assets/assetBrowserRows';

interface SystemCellProps {
  name: string;
  security: number | undefined;
}

export function SystemCell({ name, security }: SystemCellProps) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span className="min-w-0 truncate">
        <HintText content={name} desktopOnly onlyWhenTruncated>
          {name}
        </HintText>
      </span>
      <SecurityValue security={security} />
    </span>
  );
}
