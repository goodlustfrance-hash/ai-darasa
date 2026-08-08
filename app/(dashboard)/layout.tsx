import { AppSidebar } from "@/components/app-sidebar";
import { DashboardShell } from "@/components/dashboard-shell";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-aurora min-h-screen overflow-x-hidden">
      <AppSidebar />
      <DashboardShell>{children}</DashboardShell>
    </div>
  );
}
