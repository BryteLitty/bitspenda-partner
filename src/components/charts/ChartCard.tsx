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
    <Card className="shadow-card">
      <div className="flex items-start justify-between gap-3 p-5 pb-2">
        <div className="min-w-0">
          <h2 id={titleId} className="text-sm font-medium text-muted-foreground">{title}</h2>
          {headline && <p className="num mt-1 font-heading text-xl font-semibold text-foreground">{headline}</p>}
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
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
      <div className="px-5 pb-5">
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

/** Shared recharts styling that follows the theme tokens. */
export const chartTheme = {
  grid: { stroke: 'var(--border)', strokeDasharray: '3 3', vertical: false },
  axis: { stroke: 'var(--muted-foreground)', fontSize: 12, tickLine: false, axisLine: false },
  tooltip: {
    contentStyle: {
      background: 'var(--popover)',
      color: 'var(--popover-foreground)',
      border: '1px solid var(--border)',
      borderRadius: 8,
      boxShadow: 'var(--elevation-overlay)',
      fontSize: 12,
    },
    labelStyle: { color: 'var(--muted-foreground)', marginBottom: 4 },
    itemStyle: { color: 'var(--popover-foreground)' },
    cursor: { fill: 'var(--muted)', opacity: 0.6 },
  },
} as const;
