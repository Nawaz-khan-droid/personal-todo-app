import { useEffect } from 'react';

export interface SeoConfig {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
  canonicalPath?: string;
  ogType?: 'website' | 'article';
  jsonLd?: Record<string, unknown> | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonicalLink(url: string | null): void {
  const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!url) {
    existing?.remove();
    return;
  }
  const link = existing ?? document.createElement('link');
  link.setAttribute('rel', 'canonical');
  link.setAttribute('href', url);
  if (!existing) document.head.appendChild(link);
}

function setJsonLdScript(data: Record<string, unknown> | null | undefined): void {
  const existing = document.getElementById('route-jsonld');
  if (!data) {
    existing?.remove();
    return;
  }
  const script = existing ?? document.createElement('script');
  script.id = 'route-jsonld';
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(data);
  if (!existing) document.head.appendChild(script);
}

/**
 * Synchronizes document title, meta description, robots, canonical URL, Open Graph,
 * Twitter Card, and Schema.org JSON-LD per route without external helmet dependencies.
 */
export function useSeo({
  title,
  description,
  robots,
  canonicalPath,
  ogType = 'website',
  jsonLd = null,
}: SeoConfig): void {
  const jsonLdSerialized = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    document.title = title;
    const origin = window.location.origin;
    const cleanCanonical =
      robots === 'index, follow' && canonicalPath ? `${origin}${canonicalPath}` : null;

    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', robots);
    setCanonicalLink(cleanCanonical);

    upsertMeta('property', 'og:site_name', 'Personal To-Do');
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', cleanCanonical ?? window.location.href);

    upsertMeta('name', 'twitter:card', 'summary');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);

    setJsonLdScript(jsonLdSerialized ? (JSON.parse(jsonLdSerialized) as Record<string, unknown>) : null);
  }, [title, description, robots, canonicalPath, ogType, jsonLdSerialized]);
}
