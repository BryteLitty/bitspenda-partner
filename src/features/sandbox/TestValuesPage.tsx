import { PageHeader } from '@/components/shared/PageHeader';
import { ErrorState } from '@/components/shared/ErrorState';
import { Card } from '@/components/ui/card';
import { TableContainer, Table, TableCaption, THead, TBody, Tr, Th, Td, TableSkeletonRows } from '@/components/ui/table';
import { useAsync } from '@/hooks/useAsync';
import * as sandboxApi from '@/api/sandbox';

/** The sandbox's special values and what each one does, for testing every outcome. */
export function TestValuesPage() {
  const { data, loading, error, reload } = useAsync(() => sandboxApi.getTestValues(), 'sandbox-test-values');
  return (
    <div className="space-y-6">
      <PageHeader
        title="Test values"
        description="Use these in test mode, from the dashboard or the API, to get each outcome on purpose. Anything else succeeds after a few seconds."
      />
      {error ? (
        <ErrorState message="Couldn't load the test values." onRetry={reload} />
      ) : (
        <Card>
          <TableContainer>
            <Table>
              <TableCaption className="sr-only">Test values and their outcomes</TableCaption>
              <THead>
                <Tr>
                  <Th>Product</Th>
                  <Th>Use</Th>
                  <Th>What happens</Th>
                </Tr>
              </THead>
              <TBody>
                {loading && !data ? (
                  <TableSkeletonRows rows={6} cols={3} />
                ) : (
                  (data ?? []).map((v) => (
                    <Tr key={`${v.area}-${v.value}`}>
                      <Td className="font-medium">{v.area}</Td>
                      <Td className="num">{v.value}</Td>
                      <Td className="text-muted-foreground">{v.outcome}</Td>
                    </Tr>
                  ))
                )}
              </TBody>
            </Table>
          </TableContainer>
        </Card>
      )}
    </div>
  );
}
