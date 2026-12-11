import { GlassCheckbox } from '../../components/glass';
import './re-review-checkbox.css';

export function ReReviewCheckbox({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange(value: boolean): void;
  disabled?: boolean;
}) {
  return (
    <GlassCheckbox
      className="review-check"
      label="Re-review"
      disabled={disabled}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}
