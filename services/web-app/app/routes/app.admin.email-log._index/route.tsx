import { GeneralErrorBoundary } from '~/components/error-boundary';
import EmailLogPage from './email-log-page';

export { loader, action } from './route.server';

export default EmailLogPage;

export function ErrorBoundary() {
  return <GeneralErrorBoundary />;
}