import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { BASE, withBase } from "../lib/base";

export function navigate(path: string): void {
  const target = withBase(path);
  if (location.pathname === target) return;
  history.pushState({}, "", target);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function Link({
  href,
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
  };
  return (
    <a href={withBase(href)} onClick={onClick} {...rest}>
      {children}
    </a>
  );
}

export { BASE };
