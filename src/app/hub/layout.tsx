import { HubShell } from "@/components/HubShell";

export default function HubLayout({ children }: LayoutProps<"/hub">) {
  return <HubShell>{children}</HubShell>;
}
