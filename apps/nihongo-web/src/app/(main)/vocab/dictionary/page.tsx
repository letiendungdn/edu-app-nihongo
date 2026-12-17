import JmdictDictionaryView from '@/views/JmdictDictionaryView';

type JmdictDictionaryPageProps = {
  searchParams: Promise<{ q?: string | string[] }>;
};

export default async function JmdictDictionaryPage({
  searchParams,
}: JmdictDictionaryPageProps) {
  const params = await searchParams;
  const query = Array.isArray(params.q) ? params.q[0] : params.q;
  return <JmdictDictionaryView initialQuery={query ?? ''} />;
}
