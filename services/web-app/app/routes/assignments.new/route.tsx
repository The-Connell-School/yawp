import { redirect, type LoaderFunctionArgs } from 'react-router';

/** Legacy `/assignments/new` URLs redirect to the full-page builder under `/app`. */
export function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const query = url.searchParams.toString();
  const target = query
    ? `/app/assignments/new?${query}`
    : '/app/assignments/new';
  throw redirect(target);
}