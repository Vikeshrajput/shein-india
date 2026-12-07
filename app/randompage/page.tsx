export default function RandomPage() {
  return (
    <svg>
      {Array.from({ length: 5 }).map((_, i) => (
        <rect key={i} x={i * 6} y="0" width="4.4" height="14" fill="#bbb" />
      ))}
    </svg>
  );
}
