import './glass-composer-cost.css';

type Props =
  | { variant?: 'chip'; cost: string; over?: boolean; inBudgetUnits?: boolean }
  | { variant: 'warning'; quote?: { cost: string; left: string; inBudgetUnits?: boolean } };

export function GlassComposerCost(props: Props) {
  if (props.variant === 'warning') {
    const { quote } = props;
    return (
      <div className={quote ? 'glass-composer-cost-warning' : undefined} role="status">
        {quote && (
          <>
            Over daily allowance. Estimated {quote.cost}
            {quote.inBudgetUnits ? ' budget units' : ''}, {quote.left} left
          </>
        )}
      </div>
    );
  }
  return (
    <span
      className={props.over ? 'glass-composer-cost over' : 'glass-composer-cost'}
      role="img"
      aria-label={`Estimated cost ${props.cost}${props.inBudgetUnits ? ' budget units' : ' of your daily build allowance'}`}
    >
      {props.cost}
      {props.inBudgetUnits ? ' units' : ' daily'}
    </span>
  );
}
