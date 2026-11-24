"use client";

import type { ReactNode } from "react";

/**
 * A link between views of data the page already holds (a list and one of its items, Previous, Next). It changes the address with the history API and the view switches in the browser: no server request, no loading
 * state. Next.js updates usePathname and useSearchParams on pushState (Linking and Navigating, "Native History API").
 * A Cmd, Ctrl, Shift or middle click still opens the address normally, in a new tab or window.
 */
export function SoftLink({
  href,
  className,
  children,
  ...rest
}: {
  href: string;
  className?: string;
  children: ReactNode;
} & React.AriaAttributes) {
  return (
    <a
      href={href}
      className={className}
      {...rest}
      onClick={(e) => {
        if (
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey
        )
          return;
        e.preventDefault();
        softNavigate(href);
      }}
    >
      {children}
    </a>
  );
}

export function softNavigate(href: string) {
  window.history.pushState(null, "", href);
  window.scrollTo({ top: 0 });
}
