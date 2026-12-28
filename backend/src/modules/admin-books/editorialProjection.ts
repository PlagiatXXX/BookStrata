import { CharacterRole, SeriesRole } from '@prisma/client';
import type { EditorialPayload } from './editorialDraft.schema.js';
import { sanitizeExternalRatingSources } from '../books/externalRating.js';
import { readingProfileSchema } from '../books/readingProfile.schema.js';
import { publicationFacts } from '../../shared/editorial/publication.js';
import { sourceHost } from '../../lib/sourcePolicy.js';
import { ratingIdentity } from '../../shared/editorial/ratings.js';

type Previous = { title?: string; searchTitles?: string[]; externalRatings?: unknown };
const clean = (values: (string | null | undefined)[]) => [...new Set(values.flatMap(v => v?.trim() ? [v.trim()] : []))];
const links = (sources: EditorialPayload['sources'] = []) => sources.flatMap(({ title, url, place }) =>
  url ? [{ title: title?.trim() || sourceHost(url) || url, url, ...(place && { place }) }] : []);

function publicProfile(dna: EditorialPayload['dna']) {
  const keys = ['storyFocus', 'emotionalWeight', 'pace', 'darkness', 'scope', 'complexity'] as const;
  if (!dna || keys.some(key => dna[key]?.value == null)) return null;
  const confidence: Record<string, number> = { high: 1, good: 0.8, medium: 0.6, preliminary: 0.3 };
  const profile = readingProfileSchema.parse({
    ...Object.fromEntries(keys.map(key => [key, dna[key]?.value])),
    confidence: Object.fromEntries(keys.map(key => [key, confidence[dna[key]?.level ?? ''] ?? 0])),
    ...(dna.analysisPublic && dna.analysis?.trim() ? { analysis: dna.analysis.trim() } : {}),
    genreConfidence: dna.genreConfidence, source: 'manual',
  });
  // В публичный профиль попадает только текст, подготовленный для читателей.
  return profile.analysis ? { ...profile, analysisPublic: true } : profile;
}

export function projectRatings(data: EditorialPayload, previous: unknown) {
  const sources = new Map<string, { platform: string; score: number; scale: number; votes: number; url?: string }>();
  if (typeof previous === 'string') {
    try { previous = JSON.parse(previous); } catch { previous = []; }
  }
  for (const entry of Array.isArray(previous) ? previous : []) {
    const [value] = sanitizeExternalRatingSources([entry]);
    if (value) sources.set(value.platform, { ...value, ...(typeof entry.url === 'string' && /^https?:\/\//.test(entry.url) && { url: entry.url }) });
  }
  data.book.ratings?.forEach(({ site, score, scale, count, ref }, i) => {
    const [value] = sanitizeExternalRatingSources([{ platform: site, score, scale, votes: count }]);
    if (!value) return;
    const decision = data.decisions?.find(d => d.path === `book.ratings[${i}]` && d.comment === ratingIdentity(data, i));
    const source = data.sources?.find(s => ref && s.id === ref && s.status === 'read' && (s.step ?? 'passport') === 'passport');
    if (decision?.action === 'rejected') sources.delete(value.platform);
    if (decision?.action === 'confirmed' && source?.url) sources.set(value.platform, { ...value, url: source.url });
  });
  return [...sources.values()];
}

/** Только перечисленные здесь поля разрешены в публичном каталоге. */
export function projectEditorial(data: EditorialPayload, previous: Previous = {}) {
  const { book: b, cover, guide, insights } = data;
  const { edition: ed = {}, series } = b;
  const title = b.title?.trim() || 'Новая книга';
  const authors = b.anonymous ? [] : (b.authors ?? []).flatMap((_, position) => {
    const authorId = b.authorIds?.[position] ?? (position === 0 ? b.authorId : null);
    return authorId ? [{ position, authorId }] : [];
  });
  const editorialInfo = {
    authorNames: b.anonymous ? [] : b.authors?.map(name => name.trim()),
    originalTitle: b.originalTitle, unofficialTitle: b.unofficialTitle, alternateTitles: clean(b.alternateTitles ?? []),
    anonymous: b.anonymous, serialYears: b.serialYears, firstVolumeYear: b.firstVolumeYear, contents: b.contents,
    seriesName: series?.name, seriesType: series?.type, originalSeriesName: series?.originalName,
    edition: { format: ed.format, year: ed.year, publisher: ed.publisher, translators: ed.translators,
      illustrators: ed.illustrators, compilers: ed.compilers },
  };
  const evidence = insights?.evidence;
  const claims = evidence?.claims ?? [];
  const statement = (c: typeof claims[number]) => [c.claim, c.basis].filter(Boolean).join(' — ');
  const format = (items: NonNullable<typeof guide>['likes']) => items?.map(i => [i.preference, i.reason].filter(Boolean).join(' — ')).join('; ');
  const takeaways = clean(guide?.key_takeaways ?? []);
  const hasGuide = guide && (guide.short_hook || guide.howToRead || guide.before?.length || guide.likes?.length || guide.friction?.length
    || guide.target_audience || guide.friction_points || guide.not_recommended_for || takeaways.length);
  const book = {
    title, author: b.anonymous ? null : clean(b.authors ?? []).join(', '), authorId: authors.find(a => !a.position)?.authorId ?? null,
    searchTitles: clean([...(previous.searchTitles ?? []), previous.title, b.originalTitle, ...editorialInfo.alternateTitles]).filter(t => t !== title),
    slug: b.slug?.trim() ?? '', genre: b.genre?.trim() ?? '', tags: clean(b.tags ?? []), description: b.description?.trim() ?? '',
    coverImageUrl: cover.coverImageUrl?.trim() || '/images/books/default-cover.jpg', ogImageUrl: cover.ogImageUrl || null, animatedCoverUrl: cover.animatedCoverUrl || null,
    publishedYear: b.firstYear ?? null, isbn: ed.isbn || null, pageCount: ed.pages ?? null,
    ageRating: ed.age && /^(0|6|12|16|18)\+$/.test(ed.age) ? ed.age : null,
    seriesId: series?.id ?? null, seriesOrder: series?.number ?? null,
    seriesRole: Object.values(SeriesRole).find(role => role === series?.role) ?? SeriesRole.main,
    editorialInfo, externalRatings: projectRatings(data, previous.externalRatings), readingProfile: publicProfile(data.dna),
    readingGuide: hasGuide ? {
      short_hook: guide.short_hook || '', howToRead: guide.howToRead, likes: guide.likes, friction: guide.friction, before: guide.before,
      target_audience: format(guide.likes) || guide.target_audience || '', friction_points: format(guide.friction) || guide.friction_points || '',
      not_recommended_for: guide.not_recommended_for || '', reading_pace: guide.reading_pace || '', difficulty: guide.difficulty || '',
      vibe: guide.vibe || '', key_takeaways: takeaways,
    } : null,
    contextChain: publicationFacts(data).map(({ title = '', text = '', icon, quoteKind, sources }) => ({
      title, text, icon: quoteKind ? 'format_quote' : icon || 'menu_book', quoteKind, sources: links(sources),
    })),
    bookInsights: insights ? {
      terms: insights.terms, frameworks: insights.frameworks, practices: insights.practices, questions: insights.questions,
      evidence: evidence ? { summary: evidence.summary, checkedAt: evidence.checkedAt, strength: evidence.strength,
        supports: claims.filter(c => c.status === 'confirmed').map(statement),
        limitations: clean([...claims.filter(c => c.status !== 'confirmed' && c.status !== 'disputed').map(statement), ...claims.map(c => c.limits)]),
        critique: claims.filter(c => c.status === 'disputed').map(statement), sources: links(claims.flatMap(c => c.sources ?? [])),
        claims: claims.map(({ claim, basis, status, limits, sources }) => ({ claim, basis, status, limits, sources: links(sources) })),
      } : null,
    } : null,
  };
  const hidden = new Set((data.characters ?? []).flatMap(c => c.privateAliases ?? []).map(a => a.trim().toLowerCase()));
  const characters = (data.characters ?? []).map(c => ({
    key: c.key!, characterId: c.characterId, name: c.name!.trim(), universeSlug: c.universeSlug ?? null,
    aliases: clean([...(c.aliases ?? []), c.originalName]).filter(a => !hidden.has(a.toLowerCase()) && a !== c.name),
    role: c.role === 'main' ? CharacterRole.protagonist : Object.values(CharacterRole).find(role => role === c.role) ?? CharacterRole.supporting,
    summary: c.description ?? '', traits: c.traits ?? [], quote: c.quote?.text ?? null,
    relations: (c.relations ?? []).map(r => ({ to: r.to!, label: r.label! })),
  }));
  return { book, characters, authors };
}
