import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { supabase, getOrCreateUser } from "@/lib/supabase";
import { toSavedRecipe } from "@/lib/savedRecipe";
import { checkLimit, limitReachedResponse } from "@/lib/subscription";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getOrCreateUser(session.user.email, session.user.name);
  const id = req ? new URL(req.url).searchParams.get("id") : null;

  if (id) {
    const { data, error } = await supabase
      .from("saved_recipes")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .single();
    if (error) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({
      recipe: toSavedRecipe(data),
    });
  }

  const { data, error } = await supabase
    .from("saved_recipes")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    recipes: data.map(toSavedRecipe),
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = await getOrCreateUser(session.user.email, session.user.name);

  const { allowed, plan, limit } = await checkLimit(userId, "saved_recipes");
  if (!allowed) return limitReachedResponse(plan, limit, "saved_recipes");

  const body = await req.json();

  const { data, error } = await supabase
    .from("saved_recipes")
    .insert({
      user_id: userId,
      title: body.title,
      ingredients: body.ingredients,
      instructions: body.instructions,
      match_percentage: body.match_percentage ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    recipe: toSavedRecipe(data),
  });
}

// Records that a recipe was cooked, and its rating.
export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const body = await req.json();
  const updates: Record<string, unknown> = {};

  if (body.cooked_count !== undefined) {
    if (!Number.isInteger(body.cooked_count) || body.cooked_count < 0) {
      return NextResponse.json({ error: "Invalid cooked_count" }, { status: 400 });
    }
    updates.cooked_count = body.cooked_count;
  }
  if (body.last_cooked_at !== undefined) {
    if (body.last_cooked_at !== null && (typeof body.last_cooked_at !== "string" || Number.isNaN(Date.parse(body.last_cooked_at)))) {
      return NextResponse.json({ error: "Invalid last_cooked_at" }, { status: 400 });
    }
    updates.last_cooked_at = body.last_cooked_at;
  }
  if (body.rating !== undefined) {
    if (body.rating !== null && (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5)) {
      return NextResponse.json({ error: "Invalid rating" }, { status: 400 });
    }
    updates.rating = body.rating;
  }
  if (Object.keys(updates).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const userId = await getOrCreateUser(session.user.email, session.user.name);

  const { data, error } = await supabase
    .from("saved_recipes")
    .update(updates)
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({ recipe: toSavedRecipe(data) });
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const userId = await getOrCreateUser(session.user.email, session.user.name);

  const { error } = await supabase
    .from("saved_recipes")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}
