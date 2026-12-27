import { describe, expect, it } from 'vitest'
import {
  accumulate,
  assetLifetime,
  futureValue,
  monthlyRateFromAnnualPercent,
  monthsToTarget,
  requiredAnnualRate,
  requiredCapitalForWithdrawal,
  requiredMonthlyContribution,
  requiredWithdrawalRate,
  sustainableMonthlyWithdrawal,
  withdrawalSeries,
} from './finance'

describe('future value / 将来の総額', () => {
  it('matches the reference case 100万円 + 毎月3万円 × 20年 × 3%', () => {
    const result = accumulate({
      initial: 100,
      monthly: 3,
      years: 20,
      annualRatePercent: 3,
      taxed: false,
    })
    expect(result.total).toBeCloseTo(1166.98, 2)
    expect(result.initial).toBeCloseTo(100, 6)
    expect(result.contributions).toBeCloseTo(720, 6)
    expect(result.gain).toBeCloseTo(346.98, 2)
  })

  it('supports monthly contributions only', () => {
    const result = accumulate({
      initial: 0,
      monthly: 3,
      years: 20,
      annualRatePercent: 3,
      taxed: false,
    })
    expect(result.initial).toBe(0)
    expect(result.contributions).toBeCloseTo(720, 6)
    expect(result.total).toBeGreaterThan(720)
  })

  it('supports lump-sum investment only', () => {
    const i = monthlyRateFromAnnualPercent(3)
    const expected = 100 * (1 + i) ** 240
    const result = accumulate({
      initial: 100,
      monthly: 0,
      years: 20,
      annualRatePercent: 3,
      taxed: false,
    })
    expect(result.contributions).toBe(0)
    expect(result.total).toBeCloseTo(expected, 8)
  })

  it('handles a 0% rate as simple sums', () => {
    const result = accumulate({
      initial: 100,
      monthly: 3,
      years: 20,
      annualRatePercent: 0,
      taxed: false,
    })
    expect(result.total).toBeCloseTo(820, 8)
    expect(result.gain).toBeCloseTo(0, 8)
  })

  it('handles zero initial and zero monthly', () => {
    const result = accumulate({
      initial: 0,
      monthly: 0,
      years: 10,
      annualRatePercent: 5,
      taxed: false,
    })
    expect(result.total).toBe(0)
    expect(result.gain).toBe(0)
  })

  it('taxes only positive gains at 20.315%', () => {
    const pretax = accumulate({
      initial: 100,
      monthly: 3,
      years: 20,
      annualRatePercent: 3,
      taxed: false,
    })
    const taxed = accumulate({
      initial: 100,
      monthly: 3,
      years: 20,
      annualRatePercent: 3,
      taxed: true,
    })
    expect(taxed.tax).toBeCloseTo(pretax.gain * 0.20315, 8)
    expect(taxed.afterTax).toBeCloseTo(pretax.total - taxed.tax, 8)
  })
})

describe('required monthly contribution / 必要な毎月積立額', () => {
  it('recovers the monthly amount from a known future value', () => {
    const future = accumulate({
      initial: 100,
      monthly: 3,
      years: 20,
      annualRatePercent: 3,
      taxed: false,
    })
    const solved = requiredMonthlyContribution({
      target: future.total,
      initial: 100,
      years: 20,
      annualRatePercent: 3,
      taxed: false,
    })
    expect(solved.ok).toBe(true)
    if (solved.ok) expect(solved.value).toBeCloseTo(3, 6)
  })

  it('returns 0 when the initial investment already reaches the target', () => {
    const solved = requiredMonthlyContribution({
      target: 100,
      initial: 100,
      years: 10,
      annualRatePercent: 3,
      taxed: false,
    })
    expect(solved).toMatchObject({ ok: true, value: 0, note: 'already_reached' })
  })

  it('works at a 0% rate', () => {
    const solved = requiredMonthlyContribution({
      target: 820,
      initial: 100,
      years: 20,
      annualRatePercent: 0,
      taxed: false,
    })
    expect(solved.ok).toBe(true)
    if (solved.ok) expect(solved.value).toBeCloseTo(3, 8)
  })

  it('solves the after-tax target', () => {
    const future = accumulate({
      initial: 50,
      monthly: 4,
      years: 15,
      annualRatePercent: 4,
      taxed: true,
    })
    const solved = requiredMonthlyContribution({
      target: future.afterTax,
      initial: 50,
      years: 15,
      annualRatePercent: 4,
      taxed: true,
    })
    expect(solved.ok).toBe(true)
    if (solved.ok) expect(solved.value).toBeCloseTo(4, 4)
  })
})

describe('time to target / 目標までの期間', () => {
  it('recovers 20 years from the reference future value', () => {
    const future = accumulate({
      initial: 100,
      monthly: 3,
      years: 20,
      annualRatePercent: 3,
      taxed: false,
    })
    const solved = monthsToTarget({
      target: future.total,
      initial: 100,
      monthly: 3,
      annualRatePercent: 3,
      taxed: false,
    })
    expect(solved.ok).toBe(true)
    if (solved.ok) {
      expect(solved.value.years).toBe(20)
      expect(solved.value.remainMonths).toBe(0)
    }
  })

  it('reports years and months for a partial period', () => {
    const solved = monthsToTarget({
      target: 130,
      initial: 100,
      monthly: 0,
      annualRatePercent: 3,
      taxed: false,
    })
    expect(solved.ok).toBe(true)
    if (solved.ok) {
      expect(solved.value.months).toBeGreaterThan(12)
      expect(solved.value.remainMonths).toBeGreaterThan(0)
    }
  })

  it('is unreachable with no principal, no contribution, and a positive target', () => {
    const solved = monthsToTarget({
      target: 100,
      initial: 0,
      monthly: 0,
      annualRatePercent: 3,
      taxed: false,
    })
    expect(solved).toEqual({ ok: false, reason: 'no_principal' })
  })

  it('is unreachable at 0% with a lump sum below the target', () => {
    const solved = monthsToTarget({
      target: 200,
      initial: 100,
      monthly: 0,
      annualRatePercent: 0,
      taxed: false,
    })
    expect(solved).toEqual({ ok: false, reason: 'unreachable' })
  })

  it('handles a 0% rate with monthly contributions', () => {
    const solved = monthsToTarget({
      target: 820,
      initial: 100,
      monthly: 3,
      annualRatePercent: 0,
      taxed: false,
    })
    expect(solved.ok).toBe(true)
    if (solved.ok) expect(solved.value.months).toBeCloseTo(240, 6)
  })
})

describe('required accumulation rate / 必要な利回り', () => {
  it('recovers 3% from the reference case', () => {
    const future = accumulate({
      initial: 100,
      monthly: 3,
      years: 20,
      annualRatePercent: 3,
      taxed: false,
    })
    const solved = requiredAnnualRate({
      target: future.total,
      initial: 100,
      monthly: 3,
      years: 20,
      taxed: false,
    })
    expect(solved.ok).toBe(true)
    if (solved.ok) expect(solved.value).toBeCloseTo(3, 4)
  })

  it('recovers a lump-sum rate in closed form', () => {
    const total = futureValue(100, 0, 120, monthlyRateFromAnnualPercent(5))
    const solved = requiredAnnualRate({
      target: total,
      initial: 100,
      monthly: 0,
      years: 10,
      taxed: false,
    })
    expect(solved.ok).toBe(true)
    if (solved.ok) expect(solved.value).toBeCloseTo(5, 6)
  })

  it('returns 0% when contributions alone already meet the target', () => {
    const solved = requiredAnnualRate({
      target: 800,
      initial: 100,
      monthly: 3,
      years: 20,
      taxed: false,
    })
    expect(solved.ok).toBe(true)
    if (solved.ok) expect(solved.value).toBeCloseTo(0, 6)
  })
})

describe('withdrawal monthly amount / 毎月いくら使えるか', () => {
  it('is higher than the no-growth withdrawal', () => {
    const monthly = sustainableMonthlyWithdrawal(3000, 25, 3)
    expect(monthly).toBeGreaterThan(3000 / (25 * 12))
    expect(monthly * 25 * 12).toBeGreaterThan(3000)
  })

  it('equals capital divided by months at 0%', () => {
    expect(sustainableMonthlyWithdrawal(3000, 25, 0)).toBeCloseTo(10, 8)
  })

  it('returns 0 for empty capital', () => {
    expect(sustainableMonthlyWithdrawal(0, 25, 3)).toBe(0)
  })
})

describe('asset lifetime / 何年もつか', () => {
  it('lasts the planned period when withdrawing the sustainable amount', () => {
    const monthly = sustainableMonthlyWithdrawal(3000, 25, 3)
    const life = assetLifetime(3000, monthly, 3)
    expect(life.ok).toBe(true)
    if (life.ok && !life.perpetual) {
      expect(life.duration.months).toBeCloseTo(300, 4)
      expect(life.cashDuration?.months).toBeLessThan(life.duration.months)
    }
  })

  it('is perpetual when returns cover the withdrawal', () => {
    const monthlyInterest = 3000 * monthlyRateFromAnnualPercent(3)
    const life = assetLifetime(3000, monthlyInterest, 3)
    expect(life).toMatchObject({ ok: true, perpetual: true })
  })

  it('handles a 0% rate', () => {
    const life = assetLifetime(120, 1, 0)
    expect(life.ok).toBe(true)
    if (life.ok && !life.perpetual) {
      expect(life.duration.years).toBe(10)
      expect(life.duration.remainMonths).toBe(0)
    }
  })

  it('treats a zero withdrawal as perpetual', () => {
    expect(assetLifetime(100, 0, 3)).toMatchObject({ ok: true, perpetual: true })
  })
})

describe('required capital / 必要な資金', () => {
  it('inverts the sustainable monthly withdrawal', () => {
    const monthly = sustainableMonthlyWithdrawal(3000, 25, 3)
    expect(requiredCapitalForWithdrawal(monthly, 25, 3)).toBeCloseTo(3000, 6)
  })

  it('equals monthly times months at 0%', () => {
    expect(requiredCapitalForWithdrawal(10, 25, 0)).toBeCloseTo(3000, 8)
  })
})

describe('required withdrawal rate / 取り崩しの必要利回り', () => {
  it('recovers 3% from a planned withdrawal', () => {
    const monthly = sustainableMonthlyWithdrawal(3000, 25, 3)
    const solved = requiredWithdrawalRate({ capital: 3000, monthly, years: 25 })
    expect(solved.ok).toBe(true)
    if (solved.ok) expect(solved.value).toBeCloseTo(3, 3)
  })

  it('returns 0% when cash withdrawals already fit', () => {
    const solved = requiredWithdrawalRate({ capital: 3000, monthly: 10, years: 25 })
    expect(solved.ok).toBe(true)
    if (solved.ok) expect(solved.value).toBeCloseTo(0, 6)
  })
})

describe('withdrawal series', () => {
  it('starts at the capital and depletes near the horizon when using the sustainable amount', () => {
    const monthly = sustainableMonthlyWithdrawal(3000, 25, 3)
    const series = withdrawalSeries({
      capital: 3000,
      monthly,
      annualRatePercent: 3,
      years: 25,
    })
    expect(series[0]?.invested).toBeCloseTo(3000, 6)
    expect(series.at(-1)?.invested ?? 1).toBeLessThan(1)
    expect(series.at(-1)?.cash ?? 1).toBe(0)
  })
})
