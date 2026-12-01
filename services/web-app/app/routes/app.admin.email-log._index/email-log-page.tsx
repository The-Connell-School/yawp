import { Form, useLoaderData, useSearchParams } from 'react-router';
import type { Route } from './+types/route';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Input } from '~/components/ui/input';
import { cn } from '~/utils/misc';

const CT_TIME: Intl.DateTimeFormatOptions = {
  timeZone: 'America/Chicago',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

function formatCt(iso: string) {
  return new Intl.DateTimeFormat('en-US', CT_TIME).format(new Date(iso));
}

function statusVariant(status: string) {
  switch (status) {
    case 'delivered':
    case 'provider_accepted':
      return 'default';
    case 'triggered':
      return 'secondary';
    case 'failed':
    case 'bounced':
    case 'complained':
      return 'destructive';
    default:
      return 'outline';
  }
}

type LoaderData = Route.ComponentProps['loaderData'];

export default function EmailLogPage() {
  const { rows, summary, detail, filters } = useLoaderData<LoaderData>();
  const [searchParams, setSearchParams] = useSearchParams();

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6 overflow-auto">
      <MotionHeader />
      <SummaryCards summary={summary} />
      <FilterBar filters={filters} />
      <Form method="post" className="flex justify-end">
        <input type="hidden" name="intent" value="reconcile" />
        <Button type="submit" variant="outline" size="sm">
          Refresh delivery status
        </Button>
      </Form>
      <Card>
        <CardHeader>
          <CardTitle>Recent sends</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm" data-testid="email-log-table">
            <thead className="border-b text-left text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Time (CT)</th>
                <th className="p-3 font-medium">Kind</th>
                <th className="p-3 font-medium">To</th>
                <th className="p-3 font-medium">Subject</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Dup</th>
                <th className="p-3 font-medium">Attempts</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    'border-b cursor-pointer hover:bg-muted/40',
                    detail?.id === row.id && 'bg-muted/60'
                  )}
                  onClick={() => {
                    const next = new URLSearchParams(searchParams);
                    next.set('detailId', row.id);
                    setSearchParams(next);
                  }}
                  data-testid={`email-log-row-${row.id}`}
                >
                  <td className="p-3 whitespace-nowrap">{formatCt(row.createdAt)}</td>
                  <td className="p-3">{row.kind ?? '—'}</td>
                  <td className="p-3 max-w-[14rem] truncate">{row.to}</td>
                  <td className="p-3 max-w-[18rem] truncate">{row.subject}</td>
                  <td className="p-3">
                    <Badge variant={statusVariant(row.status)}>{row.status}</Badge>
                  </td>
                  <td className="p-3">
                    {row.duplicateCount > 1 ? (
                      <Badge variant="outline" data-testid="duplicate-badge">
                        ×{row.duplicateCount}
                      </Badge>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="p-3">{row.attempts}</td>
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    No email log rows match these filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </CardContent>
      </Card>
      {detail ? <DetailPanel detail={detail} /> : null}
    </div>
  );
}

function MotionHeader() {
  return (
    <header>
      <h1 className="text-2xl font-semibold tracking-tight">Email audit log</h1>
      <p className="text-muted-foreground text-sm mt-1">
        Platform super-admin view of every outbound transactional email, including rendered content
        and provider delivery status.
      </p>
    </header>
  );
}

function SummaryCards({ summary }: { summary: LoaderData['summary'] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4" data-testid="email-log-summary">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Last 24h (by status)</CardTitle>
        </CardHeader>
        <CardContent className="text-xs space-y-1">
          {Object.entries(summary.last24h).map(([status, count]) => (
            <div key={status} className="flex justify-between gap-2">
              <span>{status}</span>
              <span className="font-mono">{count}</span>
            </div>
          ))}
          {!Object.keys(summary.last24h).length ? (
            <span className="text-muted-foreground">No sends</span>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Last 7d (by status)</CardTitle>
        </CardHeader>
        <CardContent className="text-xs space-y-1 max-h-40 overflow-auto">
          {Object.entries(summary.last7d).map(([status, count]) => (
            <div key={status} className="flex justify-between gap-2">
              <span>{status}</span>
              <span className="font-mono">{count}</span>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Stuck in triggered</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold" data-testid="stuck-triggered-count">
            {summary.stuckTriggered}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Older than ~10 minutes</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Duplicates (24h)</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold" data-testid="duplicate-count">
            {summary.duplicates}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function FilterBar({
  filters,
}: {
  filters: LoaderData['filters'];
}) {
  return (
    <Form method="get" className="flex flex-wrap gap-2 items-end" data-testid="email-log-filters">
      <label className="flex flex-col gap-1 text-xs">
        Kind
        <Input name="kind" defaultValue={filters.kind} className="h-8 w-40" />
      </label>
      <label className="flex flex-col gap-1 text-xs">
        Status
        <Input name="status" defaultValue={filters.status} className="h-8 w-40" placeholder="delivered" />
      </label>
      <label className="flex flex-col gap-1 text-xs">
        Recipient contains
        <Input name="to" defaultValue={filters.to} className="h-8 w-48" />
      </label>
      <label className="flex flex-col gap-1 text-xs">
        From date
        <Input name="from" type="datetime-local" defaultValue={filters.from} className="h-8" />
      </label>
      <label className="flex flex-col gap-1 text-xs">
        To date
        <Input name="toDate" type="datetime-local" defaultValue={filters.toDate} className="h-8" />
      </label>
      <Button type="submit" size="sm">
        Filter
      </Button>
    </Form>
  );
}

function DetailPanel({
  detail,
}: {
  detail: NonNullable<LoaderData['detail']>;
}) {
  return (
    <Card data-testid="email-log-detail">
      <CardHeader>
        <CardTitle className="text-base">Row detail</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <dl className="grid gap-2 md:grid-cols-2">
          <Meta label="ID" value={detail.id} />
          <Meta label="Status" value={detail.status} />
          <Meta label="Kind" value={detail.kind ?? '—'} />
          <Meta label="To" value={detail.to} />
          <Meta label="From" value={detail.from} />
          <Meta label="Provider message ID" value={detail.providerMessageId ?? '—'} />
          <Meta label="Trigger" value={detail.triggerSource ?? '—'} />
          <Meta label="Dedupe key" value={detail.dedupeKey ?? '—'} />
          <Meta label="Created (CT)" value={formatCt(detail.createdAt)} />
          <Meta label="Last event (CT)" value={detail.lastEventAt ? formatCt(detail.lastEventAt) : '—'} />
        </dl>
        {detail.providerError ? (
          <p className="text-destructive text-xs">Provider error: {detail.providerError}</p>
        ) : null}
        {detail.providerResponse ? (
          <pre className="text-xs bg-muted p-3 rounded-md overflow-auto max-h-40">
            {JSON.stringify(detail.providerResponse, null, 2)}
          </pre>
        ) : null}
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <h3 className="font-medium mb-2">HTML preview</h3>
            <iframe
              title="Email HTML preview"
              sandbox=""
              srcDoc={detail.renderedHtml}
              className="w-full h-72 border rounded-md bg-white"
            />
          </div>
          <div>
            <h3 className="font-medium mb-2">Plain text</h3>
            <pre className="text-xs whitespace-pre-wrap border rounded-md p-3 max-h-72 overflow-auto">
              {detail.renderedText}
            </pre>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-mono text-xs break-all">{value}</dd>
    </div>
  );
}