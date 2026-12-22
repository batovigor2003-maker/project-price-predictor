export function PriceCheckNotice({ text, role = 'alert', animationDurationMs }: {
  text: string;
  role?: 'alert' | 'status';
  animationDurationMs?: number;
}) {
  return <div role={role} className={animationDurationMs ? 'price-check-toast price-check-toast-animated' : 'price-check-toast'}
    style={animationDurationMs ? { animationDuration: `${animationDurationMs}ms` } : undefined}>
    {text}
  </div>;
}
