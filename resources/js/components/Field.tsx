import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

/** Keep the text at 16px or more: below that, iOS zooms in on the focused field and stays zoomed. */
const controlClassName = 'w-full rounded-xl border-2 border-solid border-cream-dark bg-white px-3 py-2.5 font-sans text-base text-ink focus:border-sun focus:outline-none';

type FieldProps = { id: string; label: ReactNode };

function Field({ id, label, children }: FieldProps & { children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1.5">
      <label htmlFor={id} className="text-[13px] font-bold">{label}</label>
      {children}
    </div>
  );
}

export function TextField({ id, label, ...props }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field id={id} label={label}>
      <input id={id} className={controlClassName} {...props} />
    </Field>
  );
}

export function SelectField({ id, label, ...props }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field id={id} label={label}>
      <select id={id} className={controlClassName} {...props} />
    </Field>
  );
}

export function TextAreaField({ id, label, ...props }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field id={id} label={label}>
      <textarea id={id} className={`${controlClassName} min-h-18 resize-y`} {...props} />
    </Field>
  );
}
