"use client"

import dynamic from "next/dynamic"

// In the browser only: every date and every hour on it is on the reader's own clock, which the server does not know,
// and the Worker's CPU limit leaves no room to render it there.
export const Traffic = dynamic(() => import("./dashboard"), {
  ssr: false,
  loading: () => <p role="status" className="py-24 text-center text-sm text-muted-foreground">Loading</p>,
})
