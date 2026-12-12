import './glass-composer-cost.css';

type Props = { cost: string } & ({ variant?: 'chip'; over?: boolean } | { variant: 'warning'; left: string });

export function GlassComposerCost(props: Props) {
  const icon = <img src="/resources/minerals.svg" alt="" />;
  if (props.variant === 'warning') {
    return (
      <div className="glass-composer-cost-warning" role="status">
        {icon}
        Needs about {props.cost}, {props.left} left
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
