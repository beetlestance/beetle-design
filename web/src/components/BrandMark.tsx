/** The logo's symbol: the letters b and d mirrored, their stems the antennae and their bowls the
    wings. Drawn as `patterns/logo.html` of the design has it. */
export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg className="mark" viewBox="0 0 48 48" width={size} height={size} fillRule="evenodd" aria-hidden="true">
      <path
        d="M3 7a3 3 0 0 1 6 0V25.84A10 10 0 1 1 3 35ZM13 31.2a3.8 3.8 0 1 0 0 7.6a3.8 3.8 0 1 0 0-7.6Z"
        fill="currentColor"
      />
      <path
        d="M45 7a3 3 0 0 0-6 0V25.84A10 10 0 1 0 45 35ZM35 31.2a3.8 3.8 0 1 1 0 7.6a3.8 3.8 0 1 1 0-7.6Z"
        fill="var(--color-brand-primary)"
      />
    </svg>
  );
}
