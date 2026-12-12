import type { ButtonHTMLAttributes, KeyboardEvent, MouseEventHandler } from 'react';

/** The shell consumes Enter for spatial navigation, including injected gamepad confirm. */
export function glassEnterActivation(event: KeyboardEvent<HTMLButtonElement>): void {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) event.currentTarget.click();
}

/** ARIA-disabled controls stay focusable but must not activate or bubble a click. */
export function glassActivation(
  disabled: ButtonHTMLAttributes<HTMLButtonElement>['aria-disabled'],
  onClick?: MouseEventHandler<HTMLButtonElement>,
): MouseEventHandler<HTMLButtonElement> {
  return (event) => {
    if (disabled === true || disabled === 'true') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onClick?.(event);
  };
}
