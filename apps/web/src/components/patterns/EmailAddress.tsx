import { cn } from "@/lib/utils";

/**
 * An e-mail address that wraps instead of widening the layout (VA-25). It prefers the break right after "@"
 * (a `<wbr>`, which copy and paste ignore) and breaks anywhere only when one part alone is too long.
 */
export function EmailAddress({ email, className }: { email: string; className?: string }) {
  const at = email.lastIndexOf("@");
  return (
    <span className={cn("wrap-anywhere", className)}>
      {at > 0 ? (
        <>
          {email.slice(0, at + 1)}
          <wbr />
          {email.slice(at + 1)}
        </>
      ) : (
        email
      )}
    </span>
  );
}
