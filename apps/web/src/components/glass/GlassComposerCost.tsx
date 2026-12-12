import './glass-composer-cost.css';

type Props =
  | { variant?: 'chip'; cost: string; over?: boolean; inBudgetUnits?: boolean }
  | { variant: 'warning'; quote?: { cost: string; left: string; inBudgetUnits?: boolean } };

export function GlassComposerCost(props: Props) {
  const icon = <img src="/resources/minerals.svg" alt="" />;
  if (props.variant === 'warning') {
    const { quote } = props;
    return (
      <div className={quote ? 'glass-composer-cost-warning' : undefined} role="status">
        {quote && (
          <>
            {!quote.inBudgetUnits && icon}
            Needs about {quote.cost}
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
      aria-label={props.inBudgetUnits ? `About ${props.cost} budget units` : `About ${props.cost} of your Minerals`}
    >
      {!props.inBudgetUnits && icon}
      {props.cost}
      {props.inBudgetUnits ? ' units' : ''}
    </span>
  );
}
