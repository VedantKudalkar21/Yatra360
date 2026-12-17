import { forwardRef, useState } from "react";
import { CalendarDays, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

const inputClass =
  "file:text-foreground placeholder:text-muted-foreground selection:bg-primary " +
  "selection:text-primary-foreground dark:bg-input/30 border-input h-9 w-full " +
  "min-w-0 rounded-md border bg-transparent px-3 py-1 text-base shadow-xs " +
  "transition-[color,box-shadow] outline-none file:inline-flex file:h-7 " +
  "file:border-0 file:bg-transparent file:text-sm file:font-medium " +
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 " +
  "md:text-sm focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] " +
  "aria-invalid:border-destructive aria-invalid:ring-destructive/20 " +
  "dark:aria-invalid:ring-destructive/40";

const Input = forwardRef(function Input(
  { className, type, onClick, onKeyDown, ...props },
  ref
) {
  const [useNativeIndicator, setUseNativeIndicator] = useState(false);
  const isPickerField = type === "date" || type === "time";

  if (!isPickerField) {
    return (
      <input
        {...props}
        ref={ref}
        type={type}
        data-slot="input"
        onClick={onClick}
        onKeyDown={onKeyDown}
        className={cn(inputClass, className)}
      />
    );
  }

  const PickerIcon = type === "date" ? CalendarDays : Clock;
  const supportsIndicatorStyle =
    typeof CSS !== "undefined" &&
    CSS.supports("selector(input::-webkit-calendar-picker-indicator)");

  const showCustomIcon = supportsIndicatorStyle && !useNativeIndicator;

  function openPicker(input) {
    if (
      input.readOnly ||
      input.matches(":disabled") ||
      typeof input.showPicker !== "function"
    ) {
      return false;
    }

    try {
      input.showPicker();
      return true;
    } catch {
      setUseNativeIndicator(true);
      return false;
    }
  }

  function handleClick(event) {
    onClick?.(event);

    if (!event.defaultPrevented && openPicker(event.currentTarget)) {
      event.preventDefault();
    }
  }

  function handleKeyDown(event) {
    onKeyDown?.(event);

    if (event.defaultPrevented) return;

    const wantsPicker =
      event.key === "Enter" || (event.altKey && event.key === "ArrowDown");

    if (wantsPicker && openPicker(event.currentTarget)) {
      event.preventDefault();
    }
  }

  return (
    <span className="relative block w-full min-w-0">
      <input
        {...props}
        ref={ref}
        type={type}
        data-slot="input"
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={cn(
          inputClass,
          className,
          showCustomIcon &&
            "relative cursor-pointer pr-11 " +
            "[&::-webkit-calendar-picker-indicator]:absolute " +
            "[&::-webkit-calendar-picker-indicator]:inset-y-0 " +
            "[&::-webkit-calendar-picker-indicator]:right-0 " +
            "[&::-webkit-calendar-picker-indicator]:h-full " +
            "[&::-webkit-calendar-picker-indicator]:w-11 " +
            "[&::-webkit-calendar-picker-indicator]:cursor-pointer " +
            "[&::-webkit-calendar-picker-indicator]:opacity-0"
        )}
      />

      {showCustomIcon && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground"
        >
          <PickerIcon className="size-[18px]" />
        </span>
      )}
    </span>
  );
});

export { Input };