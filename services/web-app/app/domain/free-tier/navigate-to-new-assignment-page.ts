import { useLocation, useNavigate } from 'react-router';
import {
  buildNewAssignmentPageHref,
  type NewAssignmentPageHrefOptions,
} from '~/domain/free-tier/new-assignment-page-url';

export type { NewAssignmentPageHrefOptions as NavigateToNewAssignmentPageOptions };

export function useNavigateToNewAssignmentPage() {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    options: NewAssignmentPageHrefOptions & { replace?: boolean } = {}
  ) => {
    const exitTo =
      options.exitTo ?? `${location.pathname}${location.search}`;
    const { replace, ...hrefOptions } = options;
    void navigate(buildNewAssignmentPageHref({ ...hrefOptions, exitTo }), {
      replace: replace === true,
    });
  };
}
