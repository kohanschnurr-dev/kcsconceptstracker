DROP POLICY IF EXISTS "Anyone can request a demo" ON public.demo_bookings;
REVOKE INSERT ON public.demo_bookings FROM anon, authenticated;