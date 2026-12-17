import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { supabase, getOrCreateUser } from "@/lib/supabase";
import { shortName } from "@/lib/pantryOwner";
import DashboardShell from "@/components/DashboardShell";

// Name of the person whose pantry this user joined, or null if it's their own.
async function sharedPantryOwnerName(userId: string): Promise<string | null> {
  const { data: me } = await supabase
    .from("users")
    .select("pantry_owner_id")
    .eq("id", userId)
    .maybeSingle();
  if (!me?.pantry_owner_id) return null;
  const { data: owner } = await supabase
    .from("users")
    .select("name, email")
    .eq("id", me.pantry_owner_id)
    .maybeSingle();
  return owner ? shortName(owner.name, owner.email) : null;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ joined?: string; preview?: string }>
}) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    redirect("/");
  }

  const { joined, preview } = await searchParams;
  const userId = await getOrCreateUser(session.user.email, session.user.name);
  const ownerName = await sharedPantryOwnerName(userId).catch(() => null);
  // ?preview=roommate lets a pantry owner see the simple view their roommate gets.
  // It's the same shared list, so only the layout changes.
  const previewing = preview === "roommate" && !ownerName;
  const ownName = session.user.name?.trim().split(/\s+/)[0] || session.user.email.split("@")[0];

  return (
    <DashboardShell
      userName={session.user?.name}
      joinedPantryOf={joined ?? null}
      sharedPantryOf={previewing ? ownName : ownerName}
      previewingRoommate={previewing}
    />
  );
}
