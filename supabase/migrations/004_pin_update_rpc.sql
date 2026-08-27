-- ============================================================
-- 004_pin_update_rpc.sql
-- Run in Supabase SQL Editor (Dashboard > SQL Editor > New query)
-- Creates a SECURITY DEFINER function to allow users to update
-- their own PIN hash, bypassing the restrictive RLS policy that
-- blocks client-side pin_hash updates.
-- ============================================================

CREATE OR REPLACE FUNCTION public.update_user_pin(p_pin_hash TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id UUID;
BEGIN
  -- Ensure the caller is authenticated
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Update the pin_hash for the authenticated user only
  UPDATE public.profiles
  SET pin_hash = p_pin_hash
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Profile not found');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;
