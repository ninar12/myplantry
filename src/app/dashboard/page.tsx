import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import DashboardShell from "@/components/DashboardShell";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ joined?: string }>
}) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/");
  }

  const { joined } = await searchParams;

  return <DashboardShell userName={session.user?.name} joinedPantryOf={joined ?? null} />;
}
