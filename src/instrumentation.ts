import type { Instrumentation } from 'next';
import { reportEvent } from './lib/report-event';

export const onRequestError: Instrumentation.onRequestError = (error) => {
  if (!(error instanceof Error && error.name === 'AbortError'))
    reportEvent({ type: 'error', status: 500 });
};
