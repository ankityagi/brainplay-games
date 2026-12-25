interface StarsProps {
  count: 0 | 1 | 2 | 3;
  size?: 'sm' | 'lg';
}

export default function Stars({ count, size = 'sm' }: StarsProps) {
  const cls = size === 'lg' ? 'text-6xl bp-stars-big' : 'text-xl';
  return (
    <span className={`${cls} tracking-tighter`} aria-label={`${count} out of 3 stars`}>
      {[1, 2, 3].map((i) => (
        <span key={i} style={{ animationDelay: `${i * 0.28}s` }} className={i <= count ? 'bp-star is-on' : 'bp-star'}>
          ★
        </span>
      ))}
    </span>
  );
}
