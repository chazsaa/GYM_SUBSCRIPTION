-- ============================================================
-- GymFit: Disable new Card payments
-- Preserve historical Card records and existing workflows.
-- ============================================================

begin;

-- 1. Update start_payment().
-- Only GCash and Maya are accepted for online payments.

create or replace function public.start_payment(
  p_kind text,
  p_plan_id integer,
  p_method text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_plan public.plans;
  v_sub public.subscriptions;
  v_pay public.payments;
  v_quote jsonb;
  v_amount int;
  v_sub_id uuid;
  v_done jsonb;
begin
  if v_uid is null then
    raise exception 'not_logged_in';
  end if;

  if p_kind is null or p_kind not in ('new', 'renewal', 'upgrade') then
    raise exception 'invalid_kind';
  end if;

  if p_method is null or p_method not in ('gcash', 'maya') then
    raise exception 'online_payment_required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));
  perform public.expire_my_memberships();

  update public.payments
  set status = 'cancelled'
  where user_id = v_uid
    and status = 'pending'
    and method <> 'gym';

  if p_kind = 'new' then
    select *
    into v_plan
    from public.plans
    where id = p_plan_id
      and is_active;

    if not found then
      raise exception 'plan_not_available';
    end if;

    select *
    into v_sub
    from public.subscriptions
    where user_id = v_uid
      and status = 'pending'
    for update;

    if found then
      if v_sub.plan_id <> v_plan.id then
        raise exception 'already_has_membership';
      end if;

      v_sub_id := v_sub.id;

      select *
      into v_pay
      from public.payments
      where user_id = v_uid
        and status = 'pending'
        and subscription_id = v_sub.id;

      if found then
        update public.payments
        set method = p_method
        where id = v_pay.id
        returning * into v_pay;

        update public.subscriptions
        set method = p_method
        where id = v_sub.id;

        perform public._log_payment_event(
          v_pay.id,
          'switched_to_online',
          v_uid,
          jsonb_build_object('method', p_method)
        );

        return jsonb_build_object(
          'payment_id', v_pay.id,
          'reference', v_pay.reference,
          'amount', v_pay.amount,
          'status', 'pending',
          'mode', public.payments_mode()
        );
      end if;

    elsif exists (
      select 1
      from public.subscriptions
      where user_id = v_uid
        and status in ('pending', 'active')
    ) then
      raise exception 'already_has_membership';

    else
      insert into public.subscriptions (
        user_id, plan_id, status, method
      )
      values (
        v_uid, v_plan.id, 'pending', p_method
      )
      returning id into v_sub_id;
    end if;

    v_amount := v_plan.amount;

  elsif p_kind = 'renewal' then
    select *
    into v_sub
    from public.subscriptions
    where user_id = v_uid
    order by created_at desc
    limit 1
    for update;

    if not found or v_sub.status = 'cancelled' then
      raise exception 'nothing_to_renew';
    end if;

    if v_sub.status = 'pending' then
      raise exception 'payment_pending';
    end if;

    select *
    into v_plan
    from public.plans
    where id = coalesce(v_sub.next_plan_id, v_sub.plan_id)
      and is_active;

    if not found then
      raise exception 'plan_not_available';
    end if;

    v_sub_id := v_sub.id;
    v_amount := v_plan.amount;

  else
    v_quote := public.quote_plan_change(p_plan_id);

    if v_quote->>'kind' <> 'upgrade' then
      raise exception 'not_an_upgrade';
    end if;

    select *
    into v_plan
    from public.plans
    where id = p_plan_id;

    select id
    into v_sub_id
    from public.subscriptions
    where user_id = v_uid
      and status = 'active'
      and end_date > v_now;

    v_amount := (v_quote->>'charge')::int;
  end if;

  insert into public.payments (
    user_id, subscription_id, plan_id, amount,
    method, kind, status, reference, created_at
  )
  values (
    v_uid, v_sub_id, v_plan.id, v_amount,
    p_method, p_kind, 'pending',
    public.gen_payment_reference(), v_now
  )
  returning * into v_pay;

  perform public._log_payment_event(
    v_pay.id,
    'created',
    v_uid,
    jsonb_build_object('method', p_method, 'kind', p_kind)
  );

  if v_amount = 0 then
    v_done := public._finalize_payment(v_pay.id, 'no_charge', null);

    return v_done || jsonb_build_object(
      'reference', v_pay.reference,
      'amount', 0,
      'status', 'paid',
      'mode', public.payments_mode()
    );
  end if;

  return jsonb_build_object(
    'payment_id', v_pay.id,
    'reference', v_pay.reference,
    'amount', v_pay.amount,
    'status', 'pending',
    'mode', public.payments_mode()
  );
end;
$function$;


-- 2. Shared Card restriction trigger function.

create or replace function public.reject_new_card_payment_method()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.method = 'card' then
      raise exception 'card_payment_method_disabled';
    end if;

  elsif tg_op = 'UPDATE' then
    if new.method = 'card'
       and old.method is distinct from new.method then
      raise exception 'card_payment_method_disabled';
    end if;
  end if;

  return new;
end;
$$;


-- 3. Payments trigger.

drop trigger if exists reject_new_card_payment_insert
on public.payments;

create trigger reject_new_card_payment_insert
before insert or update of method
on public.payments
for each row
execute function public.reject_new_card_payment_method();


-- 4. Subscriptions trigger.

drop trigger if exists reject_new_card_subscription_insert
on public.subscriptions;

create trigger reject_new_card_subscription_insert
before insert or update of method
on public.subscriptions
for each row
execute function public.reject_new_card_payment_method();


-- 5. Restrict direct execution of the trigger function.

revoke all
on function public.reject_new_card_payment_method()
from public, anon, authenticated;

commit;
