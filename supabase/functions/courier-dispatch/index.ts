// Supabase Edge Function Stub: Steadfast / Pathao / REDX Dispatch
// Store STEADFAST_API_KEY, STEADFAST_SECRET_KEY, PATHAO_CLIENT_SECRET, REDX_API_TOKEN in Supabase Secrets.
Deno.serve(async (req) => {
  const { provider, orderNumber } = await req.json();
  return new Response(
    JSON.stringify({
      ok: false,
      provider,
      orderNumber,
      message: 'Configure courier API secrets in Supabase Edge Functions before live dispatch.',
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});
