import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'
import { isYes } from '../lib/format'
import { Icon } from './icons'
import type { IconName } from './icons'

// --- Card --------------------------------------------------------------
interface CardProps extends HTMLAttributes<HTMLDivElement> {
  className?: string
  children?: ReactNode
}
export function Card({ className = '', children, ...rest }: CardProps) {
  return (
    <div className={`panel ${className}`} {...rest}>
      {children}
    </div>
  )
}

// --- Button ------------------------------------------------------------
type ButtonVariant = 'primary' | 'success' | 'ghost' | 'danger' | 'subtle'
type ButtonSize = 'sm' | 'md' | 'lg'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-gold text-[#0b1120] font-semibold hover:brightness-110',
  success: 'bg-up text-[#06231a] font-semibold hover:brightness-110',
  ghost: 'border border-border text-ink-dim hover:text-ink hover:border-ink-faint',
  danger: 'border border-down/45 text-down hover:bg-down/10',
  subtle: 'bg-surface-2 text-ink hover:bg-[#26324f]',
}
const SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-5 py-3 text-sm',
}
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
  icon?: IconName
  children?: ReactNode
}
export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  icon,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg transition
        cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed
        ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  )
}

// --- Outcome badge (YES / NO) -----------------------------------------
interface OutcomeBadgeProps {
  outcome?: string
  size?: 'sm' | 'md'
}
export function OutcomeBadge({ outcome, size = 'md' }: OutcomeBadgeProps) {
  const yes = isYes(outcome)
  const pad = size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-semibold ${pad}
        ${yes ? 'bg-up/15 text-up' : 'bg-down/15 text-down'}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${yes ? 'bg-up' : 'bg-down'}`} />
      {outcome}
    </span>
  )
}

// --- Tag ---------------------------------------------------------------
type TagTone = 'default' | 'gold' | 'violet'
interface TagProps {
  children?: ReactNode
  tone?: TagTone
}
export function Tag({ children, tone = 'default' }: TagProps) {
  const tones: Record<TagTone, string> = {
    default: 'bg-surface-2 text-ink-dim border-border',
    gold: 'bg-gold/10 text-gold border-gold/30',
    violet: 'bg-violet/10 text-violet border-violet/30',
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]
      font-medium ${tones[tone]}`}>
      {children}
    </span>
  )
}

// --- Stat cell ---------------------------------------------------------
interface StatProps {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  subTone?: 'dim' | 'up' | 'down'
  big?: boolean
}
export function Stat({ label, value, sub, subTone = 'dim', big = false }: StatProps) {
  const tone =
    subTone === 'up' ? 'text-up' : subTone === 'down' ? 'text-down' : 'text-ink-faint'
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-faint">
        {label}
      </span>
      <span className={`tnum font-semibold text-ink ${big ? 'text-4xl' : 'text-2xl'}`}>
        {value}
      </span>
      {sub != null && <span className={`text-xs ${tone}`}>{sub}</span>}
    </div>
  )
}

// --- Probability meter -------------------------------------------------
interface ProbBarProps {
  price: unknown
  outcome?: string
  className?: string
}
export function ProbBar({ price, outcome, className = '' }: ProbBarProps) {
  const pctVal = Math.max(0, Math.min(100, Math.round((Number(price) || 0) * 100)))
  const yes = isYes(outcome)
  return (
    <div className={className}>
      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
        <div
          className={`h-full rounded-full transition-all ${yes ? 'bg-up' : 'bg-down'}`}
          style={{ width: `${pctVal}%` }}
        />
      </div>
    </div>
  )
}

// --- Info note (beginner explainer) -----------------------------------
interface InfoNoteProps {
  children?: ReactNode
  className?: string
}
export function InfoNote({ children, className = '' }: InfoNoteProps) {
  return (
    <div className={`flex max-w-4xl gap-2.5 rounded-lg border border-violet/25 bg-violet/8 p-3
      text-[13px] leading-relaxed text-ink-dim ${className}`}>
      <Icon name="info" size={16} className="mt-0.5 shrink-0 text-violet" />
      <div>{children}</div>
    </div>
  )
}

// --- Spinner -----------------------------------------------------------
export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <span
      className="inline-block rounded-full border-2 border-border border-t-gold"
      style={{ width: size, height: size, animation: 'spin .7s linear infinite' }}
    />
  )
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-20 text-ink-dim">
      <Spinner />
      <span className="text-sm">{label}</span>
    </div>
  )
}

// --- Empty state -------------------------------------------------------
interface EmptyProps {
  icon?: string
  title: ReactNode
  children?: ReactNode
}
export function Empty({ icon = 'info', title, children }: EmptyProps) {
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-center">
      <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-xl
        border border-border bg-surface-2 text-ink-faint">
        <Icon name={icon} size={22} />
      </div>
      <p className="font-display text-lg font-semibold text-ink">{title}</p>
      {children && <p className="max-w-sm text-sm text-ink-dim">{children}</p>}
    </div>
  )
}

// --- Section heading ---------------------------------------------------
interface SectionHeadProps {
  title: ReactNode
  hint?: ReactNode
  action?: ReactNode
}
export function SectionHead({ title, hint, action }: SectionHeadProps) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-lg text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>}
      </div>
      {action}
    </div>
  )
}
