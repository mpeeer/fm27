import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { ClubCrest } from '@/components/ClubCrest';

export function ordinal(n: number) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return 'th';
  return { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th';
}

export function ptsLabel(pts: number) {
  return `${pts} ${pts === 1 ? 'pt' : 'pts'}`;
}

/** Pick dark ink or white text for a club colour, whichever has more contrast. */
export function inkOn(primary: string) {
  const hex = String(primary || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return '#10241c';
  const lin = [0, 2, 4]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  const withWhite = 1.05 / (lum + 0.05);
  const withInk = (lum + 0.05) / 0.0646; // #10241c has a relative luminance of about 0.0146
  return withWhite >= withInk ? '#ffffff' : '#10241c';
}

export function PageHeader({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="display text-[clamp(2.3rem,4vw,3.1rem)]">{title}</h1>
        {lead ? <p className="mt-2 max-w-[62ch] text-[0.95rem] leading-relaxed text-ink-soft">{lead}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

export function FormChips({ form, className }: { form: string[]; className?: string }) {
  if (!form || form.length === 0) return <span className={cn('text-xs text-ink-faint', className)}>No matches yet</span>;
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      {form.map((r, i) => (
        <span key={i} className={cn('form-chip', `form-${r}`)} aria-label={r === 'W' ? 'Win' : r === 'D' ? 'Draw' : 'Loss'}>{r}</span>
      ))}
    </span>
  );
}

type LineTeam = {
  id?: string;
  name: string;
  short: string;
  primary: string;
  secondary: string;
  ink?: string;
  pattern?: string;
};

export function MatchScoreLine({ teams, score, caption }: { teams: LineTeam[]; score: number[]; caption?: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5">
      {[0, 1].map((side) => (
        <div key={side} className={cn('flex min-w-0 flex-col items-center gap-2 text-center', side === 1 && 'order-3')}>
          <ClubCrest team={teams[side]} size="lg" />
          <strong className="text-[0.92rem] font-semibold leading-tight text-ink sm:text-base">{teams[side].name}</strong>
        </div>
      ))}
      <div className="order-2 flex flex-col items-center gap-1" aria-label={`${teams[0].name} ${score[0]}, ${teams[1].name} ${score[1]}`}>
        <div className="num flex items-center gap-2 text-[clamp(3rem,9vw,4rem)] text-ink">
          <span>{score[0]}</span>
          <i className="not-italic font-medium text-ink-faint">–</i>
          <span>{score[1]}</span>
        </div>
        {caption ? <span className="label">{caption}</span> : null}
      </div>
    </div>
  );
}

function StatRow({
  label, hv, av, hp, ap, fmt = (v: number) => String(v),
}: {
  label: string; hv: number; av: number; hp: number; ap: number; fmt?: (v: number) => string;
}) {
  const hb = Math.max(hp, 3);
  const ab = Math.max(ap, 3);
  return (
    <div className="grid grid-cols-[2.6rem_1fr_2.6rem] items-center gap-3">
      <span className="num text-right text-[1.05rem] text-ink">{fmt(hv)}</span>
      <div className="min-w-0">
        <div className="text-center text-[0.72rem] font-medium text-ink-soft">{label}</div>
        <div className="mt-1 flex h-[5px] gap-[3px]" aria-hidden="true">
          <i className="block rounded-l-[3px] bg-ink" style={{ flex: `${hb.toFixed(2)} 0 0` }} />
          <i className="block rounded-r-[3px] bg-[#9db1a4]" style={{ flex: `${ab.toFixed(2)} 0 0` }} />
        </div>
      </div>
      <span className="num text-left text-[1.05rem] text-ink">{fmt(av)}</span>
    </div>
  );
}

export function StatRows({ stats, full = false }: { stats: any[]; full?: boolean }) {
  const s0 = stats[0], s1 = stats[1];
  const split = (a: number, b: number) => {
    const total = a + b;
    return total > 0 ? [(a / total) * 100, (b / total) * 100] : [50, 50];
  };
  const possTotal = s0.possession + s1.possession;
  const p0 = possTotal > 0 ? Math.round((s0.possession / possTotal) * 100) : 50;
  const p1 = 100 - p0;
  const acc0 = s0.passes > 0 ? Math.round((s0.passesCompleted / s0.passes) * 100) : 0;
  const acc1 = s1.passes > 0 ? Math.round((s1.passesCompleted / s1.passes) * 100) : 0;
  const rows: ReactNode[] = [];
  rows.push(<StatRow key="poss" label="Possession" hv={p0} av={p1} hp={p0} ap={p1} fmt={(v) => `${v}%`} />);
  const add = (key: string, label: string, a: number, b: number) => {
    const [hp, ap] = split(a, b);
    rows.push(<StatRow key={key} label={label} hv={a} av={b} hp={hp} ap={ap} />);
  };
  add('shots', 'Shots', s0.shots, s1.shots);
  add('onTarget', 'On target', s0.onTarget, s1.onTarget);
  add('saves', 'Saves', s0.saves, s1.saves);
  add('fouls', 'Fouls', s0.fouls, s1.fouls);
  if (full) {
    rows.push(<StatRow key="acc" label="Pass accuracy" hv={acc0} av={acc1} hp={acc0} ap={acc1} fmt={(v) => `${v}%`} />);
    add('passes', 'Passes', s0.passes, s1.passes);
    add('tackles', 'Tackles', s0.tackles, s1.tackles);
    add('corners', 'Corners', s0.corners, s1.corners);
    add('offsides', 'Offsides', s0.offsides, s1.offsides);
    add('yellows', 'Yellow cards', s0.yellows, s1.yellows);
    add('reds', 'Red cards', s0.reds, s1.reds);
  }
  return <div className="flex flex-col gap-2.5">{rows}</div>;
}

export function ScorersList({ summary }: { summary: any }) {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1].map((side) => {
        const t = summary.teams[side];
        const gs = summary.goals.filter((g: any) => g.team === side);
        const cs = summary.bookings.filter((b: any) => b.team === side);
        return (
          <div key={side}>
            <div className="mb-1.5 flex items-center gap-2">
              <ClubCrest team={t} size="xs" />
              <span className="text-[0.82rem] font-semibold text-ink">{t.name}</span>
            </div>
            {gs.length === 0 && cs.length === 0 ? (
              <div className="py-1 text-[0.8rem] text-ink-faint">No goals or cards</div>
            ) : (
              <>
                {gs.map((g: any, i: number) => (
                  <div key={`g${i}`} className="flex justify-between gap-3 border-b border-ink/10 py-1.5 text-[0.84rem] last:border-b-0">
                    <b className="font-medium text-ink">
                      {g.player}{g.own ? ' (own goal)' : ''}
                      {g.assist ? <span className="text-ink-faint">, assist {g.assist}</span> : null}
                    </b>
                    <em className="num not-italic text-[0.9rem] text-ink-soft">{g.minute}'</em>
                  </div>
                ))}
                {cs.map((b: any, i: number) => (
                  <div key={`c${i}`} className="flex justify-between gap-3 border-b border-ink/10 py-1.5 text-[0.84rem] last:border-b-0">
                    <b className="flex items-center gap-2 font-medium text-ink">
                      <i className={cn('block h-3 w-2 rounded-[2px]', b.card === 'red' ? 'bg-red' : 'bg-gold')} />
                      {b.player}
                    </b>
                    <em className="num not-italic text-[0.9rem] text-ink-soft">{b.minute}'</em>
                  </div>
                ))}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
