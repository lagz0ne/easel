import type { ComponentProps, JSX, ReactNode } from "react";

type Slot<T extends keyof JSX.IntrinsicElements> = ComponentProps<T> & { className?: string };

const buttonVariant = {
  default: "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
  outline:
    "border border-input bg-transparent shadow-xs hover:bg-accent hover:text-accent-foreground",
  secondary: "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
  ghost: "hover:bg-accent hover:text-accent-foreground",
} as const;

const buttonSize = {
  default: "h-9 px-4 py-2 has-[>svg]:px-3",
  sm: "h-8 gap-1.5 rounded-md px-3 has-[>svg]:px-2.5",
  icon: "size-9",
} as const;

const badgeVariant = {
  default: "border-transparent bg-primary text-primary-foreground",
  secondary: "border-transparent bg-secondary text-secondary-foreground",
  destructive: "border-transparent bg-destructive text-white",
  outline: "text-foreground",
} as const;

export function Button({
  variant = "default",
  size = "default",
  className = "",
  ...props
}: Slot<"button"> & { variant?: keyof typeof buttonVariant; size?: keyof typeof buttonSize }) {
  return (
    <button
      type="button"
      data-slot="button"
      data-variant={variant}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 ${buttonVariant[variant]} ${buttonSize[size]} ${className}`}
      {...props}
    />
  );
}

export function Badge({
  variant = "default",
  className = "",
  ...props
}: Slot<"span"> & { variant?: keyof typeof badgeVariant }) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={`inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${badgeVariant[variant]} ${className}`}
      {...props}
    />
  );
}

export function Separator({
  orientation = "horizontal",
  className = "",
}: {
  orientation?: "horizontal" | "vertical";
  className?: string;
}) {
  return (
    <div
      role="none"
      data-slot="separator"
      data-orientation={orientation}
      className={`shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-4 data-[orientation=vertical]:w-px ${className}`}
    />
  );
}

export function Card({ className = "", ...props }: Slot<"div">) {
  return (
    <div
      data-slot="card"
      className={`flex flex-col gap-4 rounded-xl border bg-card py-4 text-card-foreground shadow-sm ${className}`}
      {...props}
    />
  );
}

export function CardHeader({ className = "", ...props }: Slot<"div">) {
  return (
    <div
      data-slot="card-header"
      className={`grid auto-rows-min items-start gap-1.5 px-4 ${className}`}
      {...props}
    />
  );
}

export function CardTitle({ className = "", ...props }: Slot<"h3">) {
  return (
    <h3 data-slot="card-title" className={`leading-none font-semibold ${className}`} {...props} />
  );
}

export function CardDescription({ className = "", ...props }: Slot<"p">) {
  return (
    <p
      data-slot="card-description"
      className={`text-sm text-muted-foreground ${className}`}
      {...props}
    />
  );
}

export function CardContent({ className = "", ...props }: Slot<"div">) {
  return <div data-slot="card-content" className={`px-4 ${className}`} {...props} />;
}

export function Table({ className = "", ...props }: Slot<"table">) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto">
      <table
        data-slot="table"
        className={`w-full caption-bottom text-sm ${className}`}
        {...props}
      />
    </div>
  );
}

export function TableHeader({ className = "", ...props }: Slot<"thead">) {
  return <thead data-slot="table-header" className={`[&_tr]:border-b ${className}`} {...props} />;
}

export function TableBody({ className = "", ...props }: Slot<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={`[&_tr:last-child]:border-0 ${className}`}
      {...props}
    />
  );
}

export function TableRow({ className = "", ...props }: Slot<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={`border-b transition-colors hover:bg-muted/50 ${className}`}
      {...props}
    />
  );
}

export function TableHead({ className = "", ...props }: Slot<"th">) {
  return (
    <th
      data-slot="table-head"
      className={`h-10 px-3 text-left align-middle font-medium whitespace-nowrap text-foreground ${className}`}
      {...props}
    />
  );
}

export function TableCell({ className = "", ...props }: Slot<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={`p-3 align-top whitespace-nowrap ${className}`}
      {...props}
    />
  );
}

export function SidebarProvider({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="sidebar-wrapper"
      className="flex min-h-svh w-full bg-background text-foreground"
    >
      {children}
    </div>
  );
}

export function Sidebar({ id, children }: { id: string; children: ReactNode }) {
  return (
    <aside
      id={id}
      popover="auto"
      data-slot="sidebar"
      className="m-0 flex h-svh flex-col overflow-y-auto border-0 border-r border-sidebar-border bg-sidebar p-0 text-sidebar-foreground backdrop:bg-black/50 max-md:fixed max-md:inset-y-0 max-md:right-auto max-md:left-0 max-md:w-72 max-md:shadow-lg max-md:not-open:hidden md:sticky md:inset-auto md:top-0 md:w-64 md:shrink-0"
    >
      {children}
    </aside>
  );
}

export function SidebarHeader({ children }: { children: ReactNode }) {
  return (
    <div data-slot="sidebar-header" className="flex flex-col gap-2 p-2">
      {children}
    </div>
  );
}

export function SidebarContent({ children }: { children: ReactNode }) {
  return (
    <div data-slot="sidebar-content" className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto">
      {children}
    </div>
  );
}

export function SidebarGroup({ children }: { children: ReactNode }) {
  return (
    <div data-slot="sidebar-group" className="relative flex w-full min-w-0 flex-col p-2">
      {children}
    </div>
  );
}

export function SidebarGroupLabel({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="sidebar-group-label"
      className="flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sidebar-foreground/70"
    >
      {children}
    </div>
  );
}

export function SidebarMenu({ children }: { children: ReactNode }) {
  return (
    <ul data-slot="sidebar-menu" className="flex w-full min-w-0 flex-col gap-1">
      {children}
    </ul>
  );
}

export function SidebarMenuItem({ children }: { children: ReactNode }) {
  return (
    <li data-slot="sidebar-menu-item" className="relative">
      {children}
    </li>
  );
}

const menuButtonSize = { default: "h-8", lg: "h-12" } as const;

export function SidebarMenuButton({
  active,
  size = "default",
  ...props
}: Slot<"a"> & { active: boolean; size?: keyof typeof menuButtonSize }) {
  return (
    <a
      data-slot="sidebar-menu-button"
      data-active={active}
      aria-current={active ? "page" : undefined}
      data-size={size}
      className={`flex ${menuButtonSize[size]} w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm text-sidebar-foreground outline-hidden ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground`}
      {...props}
    />
  );
}

export function SidebarMenuSub({ children }: { children: ReactNode }) {
  return (
    <ul
      data-slot="sidebar-menu-sub"
      className="mx-3.5 flex min-w-0 translate-x-px flex-col gap-1 border-l border-sidebar-border px-2.5 py-0.5"
    >
      {children}
    </ul>
  );
}

export function SidebarMenuSubButton({ active, ...props }: Slot<"a"> & { active: boolean }) {
  return (
    <a
      data-slot="sidebar-menu-sub-button"
      data-active={active}
      aria-current={active ? "page" : undefined}
      className="flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 text-sm text-sidebar-foreground outline-hidden ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground"
      {...props}
    />
  );
}

export function SidebarMenuText({ children }: { children: ReactNode }) {
  return (
    <span
      data-slot="sidebar-menu-text"
      className="flex h-7 items-center px-2 text-sm text-sidebar-foreground/70"
    >
      {children}
    </span>
  );
}

export function SidebarInset({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="sidebar-inset"
      className="relative flex w-full min-w-0 flex-1 flex-col bg-background"
    >
      {children}
    </div>
  );
}

export function SidebarTrigger({ target }: { target: string }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="-ml-1 size-7 md:hidden"
      popoverTarget={target}
      aria-label="pages"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect width="18" height="18" x="3" y="3" rx="2" />
        <path d="M9 3v18" />
      </svg>
    </Button>
  );
}

export function Breadcrumb({ parts }: { parts: readonly string[] }) {
  return (
    <ol
      data-slot="breadcrumb-list"
      aria-label="breadcrumb"
      className="flex flex-wrap items-center gap-1.5 text-sm break-words text-muted-foreground"
    >
      {parts.map((part, at) => (
        <li
          key={`${at}-${part}`}
          data-slot="breadcrumb-item"
          className="inline-flex items-center gap-1.5"
        >
          {at === 0 ? null : (
            <span role="presentation" aria-hidden="true" className="text-muted-foreground/60">
              /
            </span>
          )}
          <span
            data-slot={at === parts.length - 1 ? "breadcrumb-page" : "breadcrumb-text"}
            className={at === parts.length - 1 ? "font-normal text-foreground" : ""}
          >
            {part}
          </span>
        </li>
      ))}
    </ol>
  );
}
