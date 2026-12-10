CREATE OR REPLACE FUNCTION public.fn_trg_admin_action_notifications()
RETURNS trigger AS $$
DECLARE
  v_owner uuid;
  v_title text;
  v_details text;
BEGIN
  v_details := COALESCE(NULLIF(NEW.reason, ''), NEW.action);

  IF NEW.target_type = 'campaign' AND NEW.target_id IS NOT NULL THEN
    SELECT owner, title
      INTO v_owner, v_title
      FROM public.campaigns
      WHERE id = NEW.target_id::bigint;

    IF v_owner IS NOT NULL THEN
      PERFORM public.fn_create_notification(
        v_owner,
        'campaign_approved',
        'Admin Action Update',
        'Admin action on campaign "' || COALESCE(v_title, NEW.target_id) || '": ' || v_details,
        '/dashboard',
        jsonb_build_object('campaign_id', NEW.target_id)
      );
    END IF;
  ELSIF NEW.target_type = 'profile' AND NEW.target_id IS NOT NULL THEN
    PERFORM public.fn_create_notification(
      NEW.target_id::uuid,
      'kyc_status',
      'Account Security Update',
      'Admin action on your profile: ' || v_details,
      '/dashboard/profile',
      '{}'::jsonb
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;
