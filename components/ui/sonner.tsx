"use client"

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

// Local edit to the stock shadcn base-mira sonner: the registry version reads
// the theme from a theme-provider package through a theme hook. This project
// has no ThemeProvider (the html element is fixed to dark), so that hook and
// its package are deliberately left out and the caller passes `theme`
// (app/layout.tsx forces "dark"). Everything else is the unmodified registry
// component, with its icon placeholders resolved to the lucide icons the
// registry names. If this file is ever reinstalled via `npx shadcn add`, the
// theme-provider import comes back -- re-apply this edit and do not add that
// package.
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
