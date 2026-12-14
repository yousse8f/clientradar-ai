export function Score({ total }: { total: number }) {
  return <mark aria-label={total + " / 100"}>{total}</mark>;
}
