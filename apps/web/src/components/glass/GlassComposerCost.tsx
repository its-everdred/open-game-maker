import './glass-composer-cost.css';

type Props =
  { variant?: 'chip'; cost: string; over?: boolean } | { variant: 'warning'; quote?: { cost: string; left: string } };

export function GlassComposerCost(props: Props) {
  const icon = <img src="/resources/minerals.svg" alt="" />;
  if (props.variant === 'warning') {
    const { quote } = props;
    return (
      <div className={quote ? 'glass-composer-cost-warning' : undefined} role="status">
        {quote && (
          <>
            {icon}
            Needs about {quote.cost}, {quote.left} left
          </>
        )}
      </div>
    );
  }
  return (
    <span
      className={props.over ? 'glass-composer-cost over' : 'glass-composer-cost'}
      role="img"
      aria-label={`About ${props.cost} of your Minerals`}
    >
      {icon}
      {props.cost}
    </span>
  );
}
