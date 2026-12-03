import { NextResponse, type NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

const intl = createMiddleware(routing);

/* `/` has no content of its own. next-intl redirects it to the visitor's locale (cookie, then Accept-Language).
   For the default locale that costs a whole round trip before first byte, so we serve /en in place instead
   (rewrite, same URL for the visitor; the page's canonical and hreflang still point at /en). Any other locale
   keeps the redirect. The answer depends on the cookie and Accept-Language, so the response varies on both. */
export default function middleware(req: NextRequest) {
  const res = intl(req);
  if (req.nextUrl.pathname !== '/') return res;
  const location = res.headers.get('location');
  if (location && new URL(location, req.url).pathname === `/${routing.defaultLocale}`) {
    const rewrite = NextResponse.rewrite(new URL(`/${routing.defaultLocale}`, req.url));
    /* no Set-Cookie / Link copied: a cacheable response must not carry per-visitor state */
    rewrite.headers.set('Vary', 'Cookie, Accept-Language');
    rewrite.headers.set('Cache-Control', 'private, no-cache');
    return rewrite;
  }
  res.headers.set('Vary', 'Cookie, Accept-Language');
  return res;
}

export const config = {
  matcher: ['/', '/(en|vi)/:path*']
};
