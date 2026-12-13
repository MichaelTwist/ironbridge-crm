import { supabaseNoSession } from '@/lib/supabase/server';

/**
 * One-click unsubscribe (RFC 8058): Gmail, Apple Mail and others show an Unsubscribe button that
 * posts "List-Unsubscribe=One-Click" here. Only POST changes anything.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{48}$/.test(token)) return new Response('not found', { status: 404 });
  const { data, error } = await supabaseNoSession().rpc('unsubscribe_email', { p_token: token });
  if (error) {
    console.error(`[db] unsubscribe_email: ${error.code}`);
    return new Response('try again later', { status: 503 });
  }
  return new Response(data === true ? 'unsubscribed' : 'not found', {
    status: data === true ? 200 : 404,
  });
}

/** A person who opens the one-click address in a browser gets the normal page. */
export async function GET(req: Request) {
  return Response.redirect(new URL('..', req.url.endsWith('/') ? req.url : `${req.url}/`), 303);
}
