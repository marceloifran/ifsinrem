import { openCalendly, CALENDLY_URL } from './calendly';

/**
 * Compatibility wrapper: Redirects Cal calls to Calendly.
 */
export const openCalDemo = (e?: React.MouseEvent | Event) => {
  openCalendly(e);
};

export { openCalendly, CALENDLY_URL };

