import { ToolShell } from "../ui/shell";

/** The search and business pages always sit in the app shell, sidebar included. */
export default function ToolLayout({ children }: LayoutProps<"/">) {
  return <ToolShell>{children}</ToolShell>;
}
