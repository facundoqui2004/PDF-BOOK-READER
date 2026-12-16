import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { navigate } from './routes';

type AppLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
};

/**
 * Enlace a una ruta interna. Clic normal: pushState sin recargar.
 * Ctrl/Cmd, Shift, Alt, clic medio o target distinto de _self: el navegador
 * maneja el enlace como siempre (pestaña nueva, etc.).
 */
export function AppLink({ href, onClick, target, ...props }: AppLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    if (target && target !== '_self') return;
    if (!href.startsWith('/') || href.startsWith('//')) return;

    event.preventDefault();
    navigate(href);
  };

  return <a href={href} target={target} onClick={handleClick} {...props} />;
}

export default AppLink;
