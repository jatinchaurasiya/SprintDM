import type { AnchorHTMLAttributes, Ref } from 'react';
import { Link as RouterLink } from 'react-router-dom';

export interface AppRouterLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href?: string;
  ref?: Ref<HTMLAnchorElement>;
}

export function AppRouterLink({ href = '#', target, rel, ref, ...rest }: AppRouterLinkProps) {
  const isExternal =
    href.startsWith('http://') ||
    href.startsWith('https://') ||
    href.startsWith('mailto:') ||
    target === '_blank';

  if (isExternal) {
    return <a ref={ref} href={href} target={target} rel={rel} {...rest} />;
  }

  return <RouterLink ref={ref} to={href} {...rest} />;
}
