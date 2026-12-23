import { MessageNotifications } from "@/components/message-notifications";
import { AppSidebar } from "@/components/app-sidebar";
import { DashboardShell } from "@/components/dashboard-shell";
import { RoleGuard } from "@/components/role-guard";
import { SubscriptionGate } from "@/components/subscription-gate";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-aurora min-h-screen overflow-x-hidden">
      <RoleGuard />
      <MessageNotifications>
      <AppSidebar />
      <DashboardShell>
        <SubscriptionGate>{children}</SubscriptionGate>
      </DashboardShell>
      </MessageNotifications>
    </div>
  );
}
