import { useId, useState } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableCaption, THead, TBody, Tr, Th, Td } from '@/components/ui/table';

export interface ChartTableColumn {
  header: string;
  numeric?: boolean;
}

interface ChartCardProps {
  title: string;
  description?: string;
  /** Headline figure shown under the title (e.g. the 7-day total). */
  headline?: React.ReactNode;
  /** One-sentence text summary of the chart, read by screen readers. */
  summary: string;
  /** The same data as rows, for the "View as table" toggle. */
  tableColumns: ChartTableColumn[];
  tableRows: React.ReactNode[][];
  loading?: boolean;
  height?: number;
  children: React.ReactNode;
}

export function ChartCard({ title, description, headline, summary, tableColumns, tableRows, loading, height = 220, children }: ChartCardProps) {
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();
  return (
    <Card>
      <div className="flex items-start justify-between gap-3 p-6 pb-3">
        <div className="min-w-0">
          <h2 id={titleId} className="font-heading text-base font-medium text-foreground">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          {headline && <p className="num mt-3 font-heading text-[1.75rem] font-semibold leading-none tracking-tight text-foreground">{headline}</p>}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setAsTable((v) => !v)}
          aria-pressed={asTable}
          aria-label={asTable ? `Show ${title} as chart` : `Show ${title} as table`}
          title={asTable ? 'Show as chart' : 'Show as table'}
        >
          {asTable ? <BarChart3 aria-hidden="true" className="h-4 w-4" /> : <Table2 aria-hidden="true" className="h-4 w-4" />}
        </Button>
      </div>
      <div className="px-6 pb-6">
        {loading ? (
          <Skeleton style={{ height }} className="w-full" />
        ) : asTable ? (
          <div style={{ minHeight: height }} className="overflow-x-auto">
            <Table>
              <TableCaption hidden>{title}</TableCaption>
              <THead>
                <tr>
                  {tableColumns.map((c) => (
                    <Th key={c.header} numeric={c.numeric}>{c.header}</Th>
                  ))}
                </tr>
              </THead>
              <TBody>
                {tableRows.map((row, i) => (
                  <Tr key={i}>
                    {row.map((cell, j) => (
                      <Td key={j} numeric={tableColumns[j]?.numeric} className="py-2">{cell}</Td>
                    ))}
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        ) : (
          <figure role="img" aria-labelledby={titleId} aria-describedby={`${titleId}-summary`} style={{ height }} className="m-0">
            {children}
            <figcaption id={`${titleId}-summary`} className="sr-only">{summary}</figcaption>
          </figure>
        )}
      </div>
    </Card>
  );
}

/** Shared recharts styling that follows the theme tokens (visionOS-like: airy grid, white pill tooltip). */
const pillTooltip = {
  contentStyle: {
    // Tooltip tokens live in index.css and are contrast-tested in src/lib/contrast.test.ts.
    background: 'var(--tooltip-bg)',
    color: 'var(--tooltip-foreground)',
    border: 'none',
    borderRadius: 14,
    padding: '8px 12px',
    boxShadow: 'var(--tooltip-shadow)',
    fontSize: 12,
  },
  labelStyle: { color: 'var(--tooltip-muted)', marginBottom: 2 },
  itemStyle: { color: 'var(--tooltip-foreground)', fontWeight: 600 },
};

export const chartTheme = {
  grid: { stroke: 'var(--foreground)', strokeOpacity: 0.07, vertical: true, horizontal: false },
  axis: { stroke: 'var(--muted-foreground)', fontSize: 12, tickLine: false, axisLine: false },
  /** Line/area charts: a thin vertical guide follows the pointer. */
  lineTooltip: { ...pillTooltip, cursor: { stroke: 'var(--foreground)', strokeOpacity: 0.6, strokeWidth: 1 } },
  /** Bar charts: a soft column highlight. */
  tooltip: { ...pillTooltip, cursor: { fill: 'var(--foreground)', fillOpacity: 0.05, radius: 12 } },
} as const;
