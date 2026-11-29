import type {
  ButtonHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { ChevronDown } from "lucide-react";

function classes(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export type ButtonVariant = "primary" | "secondary" | "ghost" | "text" | "danger";
export type ButtonSize = "small" | "medium";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
};

export function Button({
  variant = "secondary",
  size = "medium",
  fullWidth = false,
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={classes(
        "ui-button",
        `ui-button--${variant}`,
        `ui-button--${size}`,
        fullWidth && "ui-button--full",
        className,
      )}
      {...props}
    />
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: ButtonSize;
};

export function IconButton({ size = "medium", className, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      className={classes("ui-icon-button", `ui-icon-button--${size}`, className)}
      {...props}
    />
  );
}

export function InteractiveRow({ className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={classes("ui-interactive-row", className)} {...props} />;
}

export type SegmentedItem<T extends string> = {
  id: T;
  label: ReactNode;
  disabled?: boolean;
};

type SegmentedControlProps<T extends string> = {
  items: readonly SegmentedItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  itemClassName?: (item: SegmentedItem<T>, active: boolean) => string | undefined;
};

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
  itemClassName,
}: SegmentedControlProps<T>) {
  return (
    <div className={classes("ui-segmented", className)} role="group" aria-label={ariaLabel}>
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            className={classes("ui-segmented__item", active && "ui-segmented__item--active", itemClassName?.(item, active))}
            aria-pressed={active}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: ReactNode;
  wrapperClassName?: string;
};

export function SelectField({ label, wrapperClassName, className, children, ...props }: SelectFieldProps) {
  return (
    <label className={classes("ui-select-field", wrapperClassName)}>
      {label ? <span className="ui-select-field__label">{label}</span> : null}
      <span className="ui-select-field__control">
        <select className={classes("ui-select-field__select", className)} {...props}>{children}</select>
        <ChevronDown size={14} aria-hidden="true" />
      </span>
    </label>
  );
}

type ToggleButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed"> & {
  checked: boolean;
  label: ReactNode;
  description?: ReactNode;
};

export function ToggleButton({ checked, label, description, className, type = "button", ...props }: ToggleButtonProps) {
  return (
    <button
      type={type}
      className={classes("ui-toggle-row", className)}
      aria-pressed={checked}
      {...props}
    >
      <span className="ui-toggle-row__copy">
        <strong>{label}</strong>
        {description ? <small>{description}</small> : null}
      </span>
      <span className={classes("ui-toggle", checked && "ui-toggle--active")} aria-hidden="true"><i /></span>
    </button>
  );
}
