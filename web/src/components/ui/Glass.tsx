"use client";

/**
 * The site's Liquid Glass parts: the vendored components in components/liquid-glass,
 * set up once for this dark green design so every page uses the same glass.
 */
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { GlassCard } from "@/components/liquid-glass/glass-card";
import { GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator } from "@/components/liquid-glass/glass-button-group";
import { GlassActionButton } from "@/components/liquid-glass/glass-action-button";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import { Switch as GlassSwitchControl } from "@/components/liquid-glass/controls/Switch";

export { GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupSeparator, GlassActionButton, GlassDropdownMenuSeparator };

/* ---------- colours the glass is tinted with ---------- */
const GREEN = "#0c2e23"; // card glass on the dark green page
const MINT = "#2fbf8a"; // switch track when on
export const GROUP_TINT = "bg-[#123a2d] text-[#e2fdf4]"; // button groups, ghost buttons
export const PRIMARY_TINT = "bg-[#ffe03d] text-[#0d2219]"; // calls to action (the site's yellow)

const CARD_OPTICS = {
  tintColor: GREEN,
  dark: { tintColor: GREEN, tint: 0.62, borderColor: "#c9f7e7", borderAlpha: 0.16, outlineColor: "#000000", outlineAlpha: 0.25 },
};

/* ---------- surfaces ---------- */
type PanelProps = Omit<ComponentProps<typeof GlassCard>, "optics" | "material">;

/** A card of frosted green glass. Replaces the old flat `.panel` / `.card` surfaces. */
export function Panel({ className = "", children, ...rest }: PanelProps) {
  return (
    <GlassCard className={`lg rounded-[14px] ${className}`} optics={CARD_OPTICS} blur={6} {...rest}>
      {children}
    </GlassCard>
  );
}

/* ---------- buttons ---------- */
type Tone = "primary" | "ghost";
const toneClass = (tone: Tone) => (tone === "primary" ? PRIMARY_TINT : GROUP_TINT);

/** One glass button. `href` makes it a link (internal paths use Next's router). */
export function GlassButton({
  children,
  href,
  onClick,
  tone = "ghost",
  size = "md",
  className = "",
  ...rest
}: {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  className?: string;
} & Omit<ComponentProps<typeof GlassButtonGroupItem>, "children" | "className" | "onClick">) {
  return (
    <GlassButtonGroup size={size} className={`lg-btn ${toneClass(tone)} ${className}`}>
      {href ? (
        <GlassButtonGroupItem asChild>
          {href.startsWith("/") ? (
            <Link href={href} onClick={onClick}>
              {children}
            </Link>
          ) : (
            <a href={href} onClick={onClick}>
              {children}
            </a>
          )}
        </GlassButtonGroupItem>
      ) : (
        <GlassButtonGroupItem onClick={onClick} {...rest}>
          {children}
        </GlassButtonGroupItem>
      )}
    </GlassButtonGroup>
  );
}

/* ---------- segmented choice: one glass body, the chosen item lit ---------- */
export function GlassSegmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className = "",
}: {
  options: { value: T; label: ReactNode; ariaLabel?: string; className?: string; title?: string }[];
  value: T | null;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <GlassButtonGroup aria-label={label} size={size} className={`lg-seg ${GROUP_TINT} ${className}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <GlassButtonGroupItem
            key={o.value}
            aria-pressed={on}
            aria-label={o.ariaLabel}
            title={o.title}
            className={`${on ? "lg-on" : ""} ${o.className ?? ""}`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </GlassButtonGroupItem>
        );
      })}
    </GlassButtonGroup>
  );
}

/* ---------- switch ---------- */
export function GlassSwitch({ checked, onChange, label, disabled, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; hint?: string }) {
  return (
    <span className="lg-switch" title={hint}>
      <GlassSwitchControl checked={checked} onChange={onChange} label={label} disabled={disabled} theme="dark" color={MINT} size="sm" />
    </span>
  );
}

/* ---------- dropdown: a select made of glass ---------- */
export type MenuOption<T extends string> = { value: T; label: ReactNode; group?: string };

/** A choice from a list, shown as a glass menu. Options with a `group` get a separator between groups. */
export function GlassSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  display,
  className = "",
}: {
  value: T;
  options: MenuOption<T>[];
  onChange: (v: T) => void;
  label: string;
  /** What the closed control says; defaults to the chosen option's label. */
  display?: ReactNode;
  className?: string;
}) {
  const current = options.find((o) => o.value === value);
  const items: ReactNode[] = [];
  options.forEach((o, i) => {
    if (i > 0 && o.group && o.group !== options[i - 1].group) items.push(<GlassDropdownMenuSeparator key={`sep-${o.value}`} />);
    items.push(
      <GlassDropdownMenuItem key={o.value} onSelect={() => onChange(o.value)} className={o.value === value ? "lg-menu-on" : ""}>
        {o.label}
      </GlassDropdownMenuItem>
    );
  });
  return (
    <GlassDropdownMenu>
      <GlassButtonGroup size="md" className={`lg-select ${GROUP_TINT} ${className}`}>
        <GlassDropdownMenuTrigger asChild>
          <GlassButtonGroupItem aria-label={`${label}: ${typeof display === "string" ? display : typeof current?.label === "string" ? current.label : value}`}>
            <span className="lg-select-value">{display ?? current?.label}</span>
            <Chevron />
          </GlassButtonGroupItem>
        </GlassDropdownMenuTrigger>
      </GlassButtonGroup>
      <GlassDropdownMenuContent align="start" className="lg-menu">
        {items}
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  );
}

/** A glass button that opens a menu of actions or links. */
export function GlassMenu({
  label,
  items,
  size = "sm",
  align = "end",
  className = "",
  ariaLabel,
}: {
  label: ReactNode;
  items: ({ label: ReactNode; href?: string; onSelect?: () => void; download?: boolean } | "separator")[];
  size?: "sm" | "md" | "lg";
  align?: "start" | "center" | "end";
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <GlassDropdownMenu>
      <GlassButtonGroup size={size} className={`lg-btn ${GROUP_TINT} ${className}`}>
        <GlassDropdownMenuTrigger asChild>
          <GlassButtonGroupItem aria-label={ariaLabel}>{label}</GlassButtonGroupItem>
        </GlassDropdownMenuTrigger>
      </GlassButtonGroup>
      <GlassDropdownMenuContent align={align} className="lg-menu">
        {items.map((it, i) =>
          it === "separator" ? (
            <GlassDropdownMenuSeparator key={`sep-${i}`} />
          ) : (
            <GlassDropdownMenuItem
              key={i}
              onSelect={() => {
                if (it.onSelect) it.onSelect();
                else if (it.href) {
                  if (it.download) {
                    const a = document.createElement("a");
                    a.href = it.href;
                    a.download = "";
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                  } else window.location.assign(it.href);
                }
              }}
            >
              {it.label}
            </GlassDropdownMenuItem>
          )
        )}
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  );
}

function Chevron() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="lg-chevron">
      <path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
