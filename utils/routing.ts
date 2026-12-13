export type InitialRoute = '/onboarding' | '/home';

export function getInitialRoute(completed: string | null): InitialRoute {
  return completed === 'true' ? '/home' : '/onboarding';
}
