/** Sơ đồ bố cục nhỏ thay cho ký tự ⿰⿱… (nhiều font không có các ký tự này). */
const LAYOUT_SHAPES: Record<string, string> = {
  '⿰': 'M1 1h8v18H1zM11 1h8v18h-8z',
  '⿱': 'M1 1h18v8H1zM1 11h18v8H1z',
  '⿲': 'M1 1h5v18H1zM7.5 1h5v18h-5zM14 1h5v18h-5z',
  '⿳': 'M1 1h18v5H1zM1 7.5h18v5h-18zM1 14h18v5H1z',
  '⿴': 'M1 1h18v18H1zM6 6h8v8H6z',
  '⿸': 'M1 19V1h18M7 7h12v12H7z',
  '⿺': 'M1 1v18h18M7 1h12v12H7z',
  '◻': 'M1 1h18v18H1z',
  '?': 'M2 2h16v16H2zM7 7h6v6H7z',
};

export default function KanjiLayoutIcon({
  symbol,
  className,
}: {
  symbol: string;
  className?: string;
}) {
  const d = LAYOUT_SHAPES[symbol];
  if (!d) return null;
  return (
    <svg className={className ? `ks-layout-icon ${className}` : 'ks-layout-icon'} viewBox="0 0 20 20" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
