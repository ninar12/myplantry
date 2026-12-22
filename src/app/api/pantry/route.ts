import { normalizeCategory, storageFor } from "@/lib/categories";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { supabase, getOrCreateUser } from "@/lib/supabase";
import { checkLimit, limitReachedResponse } from "@/lib/subscription";
import { getPantryItems } from "@/lib/pantryItems";
import { getPantryOwnerId, shortName } from "@/lib/pantryOwner";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getOrCreateUser(session.user.email, session.user.name);

  let items;
  try {
    items = await getPantryItems(await getPantryOwnerId(userId));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getOrCreateUser(session.user.email, session.user.name);
  const ownerId = await getPantryOwnerId(userId);

  // A shared pantry's item limit follows the owner's plan.
  const { allowed, plan, limit } = await checkLimit(ownerId, "pantry_items");
  if (!allowed) return limitReachedResponse(plan, limit, "pantry_items");

  const body = await req.json();

  const { data, error } = await supabase
    .from("pantry_items")
    .insert({
      user_id: ownerId,
      added_by: userId,
      name: body.name,
      category: normalizeCategory(body.category, body.name),
      quantity: body.quantity ?? 1,
      amount: body.amount ?? null,
      opened: body.opened ?? false,
      expiration_date: body.expiration_date,
      location: storageFor(String(body.name ?? ""), body.location ?? "fridge", body.category),
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    item: {
      id: data.id,
      name: data.name,
      category: data.category,
      quantity: data.quantity,
      amount: data.amount ?? undefined,
      opened: data.opened,
      expiration_date: new Date(data.expiration_date).toISOString(),
      location: data.location,
      added_by_name: shortName(session.user.name, session.user.email),
    },
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const userId = await getOrCreateUser(session.user.email, session.user.name);
  const body = await req.json();

  const updates: Record<string, unknown> = {};
  if (body.opened !== undefined) updates.opened = body.opened;
  if (body.name !== undefined) updates.name = body.name;
  if (body.category !== undefined) updates.category = normalizeCategory(body.category, body.name);
  if (body.quantity !== undefined) updates.quantity = body.quantity;
  if ("amount" in body) updates.amount = body.amount ?? null;
  if (body.expiration_date !== undefined) updates.expiration_date = body.expiration_date;
  if (body.location !== undefined) updates.location = body.location;

  const { error } = await supabase
    .from("pantry_items")
    .update(updates)
    .eq("id", id)
    .eq("user_id", await getPantryOwnerId(userId));

  if (error) {
    console.error("PATCH pantry error:", error.message, "updates:", JSON.stringify(updates));
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const userId = await getOrCreateUser(session.user.email, session.user.name);

  const { error } = await supabase
    .from("pantry_items")
    .delete()
    .eq("id", id)
    .eq("user_id", await getPantryOwnerId(userId));

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}
