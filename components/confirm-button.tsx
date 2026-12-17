"use client";

import { Button } from "@/components/ui/button";

// A submit button that asks first. Deletes here can't be undone.
export function ConfirmButton({ message, ...props }: React.ComponentProps<typeof Button> & { message: string }) {
  return <Button type="submit" {...props} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }} />;
}
