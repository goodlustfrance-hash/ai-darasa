import { AppSidebar } from "@/components/app-sidebar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-aurora min-h-screen">
      <AppSidebar />
      <main className="min-h-screen p-6 md:ml-64 md:p-10">{children}</main>
    </div>
  );
}
