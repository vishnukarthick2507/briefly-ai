import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const CONTROL_BASE =
  "w-full rounded-xl border border-white/10 bg-white/[0.035] text-sm text-white placeholder:text-slate-500 outline-none transition duration-200 focus:border-violet-400/60 focus:ring-2 focus:ring-violet-500/20 disabled:cursor-not-allowed disabled:opacity-60";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leadingIcon?: ReactNode;
  trailing?: ReactNode;
  error?: boolean;
}

export function Input({
  className,
  leadingIcon,
  trailing,
  error = false,
  ...props
}: InputProps) {
  return (
    <div className="relative">
      {leadingIcon ? (
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
          {leadingIcon}
        </span>
      ) : null}
      <input
        aria-invalid={error || undefined}
        className={cn(
          CONTROL_BASE,
          "h-11 px-3.5",
          Boolean(leadingIcon) && "pl-10",
          Boolean(trailing) && "pr-11",
          error && "border-rose-400/60 focus:border-rose-400/70 focus:ring-rose-500/15",
          className,
        )}
        {...props}
      />
      {trailing ? (
        <span className="absolute right-1.5 top-1/2 -translate-y-1/2">{trailing}</span>
      ) : null}
    </div>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export function Textarea({ className, error = false, ...props }: TextareaProps) {
  return (
    <textarea
      aria-invalid={error || undefined}
      className={cn(
        CONTROL_BASE,
        "min-h-28 resize-y px-3.5 py-3 leading-6",
        error && "border-rose-400/60 focus:border-rose-400/70 focus:ring-rose-500/15",
        className,
      )}
      {...props}
    />
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

export function Select({ className, error = false, children, ...props }: SelectProps) {
  return (
    <div className="relative">
      <select
        aria-invalid={error || undefined}
        className={cn(
          CONTROL_BASE,
          "h-11 appearance-none px-3.5 pr-10 [&>option]:bg-[#121528] [&>option]:text-slate-100",
          error && "border-rose-400/60 focus:border-rose-400/70 focus:ring-rose-500/15",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500"
        aria-hidden
      />
    </div>
  );
}

export function Label({
  htmlFor,
  children,
  optional = false,
  className,
}: {
  htmlFor?: string;
  children: ReactNode;
  optional?: boolean;
  className?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn("flex items-center gap-2 text-[13px] font-medium text-slate-200", className)}
    >
      {children}
      {optional ? (
        <span className="font-normal text-slate-500">Optional</span>
      ) : null}
    </label>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex items-center gap-1.5 text-xs text-rose-300">
      {children}
    </p>
  );
}

export function FieldHint({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-5 text-slate-500">{children}</p>;
}
